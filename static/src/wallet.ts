import { LedgerId, TransferTransaction } from '@hashgraph/sdk';
import { HashConnect } from 'hashconnect';
import { fetchConfig } from './api.js';

export type WalletStatus = 'disconnected' | 'connecting' | 'connected';

type StatusCallback = (status: WalletStatus, accountId?: string) => void;

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

let hashConnect: HashConnect | null = null;
let accountIds: string[] = [];
let status: WalletStatus = 'disconnected';
let statusCallback: StatusCallback | null = null;

export function onStatusChange(callback: StatusCallback): void {
  statusCallback = callback;
}

function setStatus(newStatus: WalletStatus, accountId?: string): void {
  status = newStatus;
  statusCallback?.(newStatus, accountId);
}

export async function connectWallet(): Promise<void> {
  if (status === 'connecting') return;
  setStatus('connecting');

  try {
    const config = await fetchConfig();

    hashConnect = new HashConnect(
      LedgerId.MAINNET,
      config.walletconnectProjectId,
      {
        name: 'Research Agent',
        description: 'AI summaries with Hedera micropayments',
        icons: ['https://hasha2a.com/logo.png'],
        url: window.location.origin,
      },
      true,
    );

    hashConnect.pairingEvent.on((data) => {
      accountIds = data.accountIds || [];
      if (accountIds.length > 0) {
        setStatus('connected', accountIds[0]);
      } else {
        setStatus('disconnected');
      }
    });

    hashConnect.connectionStatusChangeEvent.on((state) => {
      if (!state) setStatus('disconnected');
    });

    await hashConnect.init();
    hashConnect.openPairingModal();
  } catch (err) {
    console.error('Wallet connection failed:', err);
    setStatus('disconnected');
    throw err;
  }
}

export function getAccountId(): string | null {
  return accountIds[0] || null;
}

export function isConnected(): boolean {
  return status === 'connected' && accountIds.length > 0;
}

export async function signTransaction(txBytesHex: string): Promise<string> {
  if (!hashConnect || accountIds.length === 0) {
    throw new Error('Wallet not connected');
  }

  const tx = TransferTransaction.fromBytes(hexToBytes(txBytesHex));
  const signedTx = await hashConnect.signAndReturnTransaction(accountIds[0], tx);
  return bytesToHex(new Uint8Array(signedTx.toBytes()));
}
