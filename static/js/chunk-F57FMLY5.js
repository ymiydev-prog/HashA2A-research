import {
  fetchConfig
} from "./chunk-MTXFVCJ3.js";

// static/src/wallet.ts
import { LedgerId, TransferTransaction } from "@hashgraph/sdk";
import { HashConnect } from "hashconnect";
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}
function bytesToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
var hashConnect = null;
var accountIds = [];
var status = "disconnected";
var statusCallback = null;
function onStatusChange(callback) {
  statusCallback = callback;
}
function setStatus(newStatus, accountId) {
  status = newStatus;
  statusCallback?.(newStatus, accountId);
}
async function connectWallet() {
  if (status === "connecting") return;
  setStatus("connecting");
  try {
    const config = await fetchConfig();
    hashConnect = new HashConnect(
      LedgerId.MAINNET,
      config.walletconnectProjectId,
      {
        name: "Research Agent",
        description: "AI summaries with Hedera micropayments",
        icons: ["https://hasha2a.com/logo.png"],
        url: window.location.origin
      },
      true
    );
    hashConnect.pairingEvent.on((data) => {
      accountIds = data.accountIds || [];
      if (accountIds.length > 0) {
        setStatus("connected", accountIds[0]);
      } else {
        setStatus("disconnected");
      }
    });
    hashConnect.connectionStatusChangeEvent.on((state) => {
      if (!state) setStatus("disconnected");
    });
    await hashConnect.init();
    hashConnect.openPairingModal();
  } catch (err) {
    console.error("Wallet connection failed:", err);
    setStatus("disconnected");
    throw err;
  }
}
function getAccountId() {
  return accountIds[0] || null;
}
function isConnected() {
  return status === "connected" && accountIds.length > 0;
}
async function signTransaction(txBytesHex) {
  if (!hashConnect || accountIds.length === 0) {
    throw new Error("Wallet not connected");
  }
  const tx = TransferTransaction.fromBytes(hexToBytes(txBytesHex));
  const signedTx = await hashConnect.signAndReturnTransaction(accountIds[0], tx);
  return bytesToHex(new Uint8Array(signedTx.toBytes()));
}

export {
  onStatusChange,
  connectWallet,
  getAccountId,
  isConnected,
  signTransaction
};
