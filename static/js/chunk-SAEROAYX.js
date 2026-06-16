import {
  fetchConfig
} from "./chunk-JF4D5I6M.js";

// static/src/wallet.ts
import { LedgerId, TransferTransaction } from "@hashgraph/sdk";
import { HashConnect } from "hashconnect";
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
  const tx = TransferTransaction.fromBytes(Buffer.from(txBytesHex, "hex"));
  const signedTx = await hashConnect.signAndReturnTransaction(accountIds[0], tx);
  return Buffer.from(signedTx.toBytes()).toString("hex");
}

export {
  onStatusChange,
  connectWallet,
  getAccountId,
  isConnected,
  signTransaction
};
