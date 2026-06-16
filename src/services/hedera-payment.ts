import { Client, PrivateKey, AccountId, TransferTransaction, Hbar, TransactionId } from '@hashgraph/sdk';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

export class HederaPaymentService {
  private client: Client | null = null;
  private treasuryId: AccountId | null = null;

  constructor() {
    try {
      if (config.hedera.treasuryAccountId && config.hedera.treasuryPrivateKey) {
        this.client = (config.hedera.network === 'mainnet' ? Client.forMainnet() : Client.forTestnet()).setOperator(
          AccountId.fromString(config.hedera.treasuryAccountId),
          PrivateKey.fromStringECDSA(config.hedera.treasuryPrivateKey),
        );
        this.treasuryId = AccountId.fromString(config.hedera.treasuryAccountId);
        logger.info({ network: config.hedera.network, treasury: config.hedera.treasuryAccountId }, 'Hedera client initialized');
      }
    } catch (error) {
      logger.warn({ error }, 'Hedera credentials not configured. Payment features will be disabled.');
    }
  }

  private getClient(): Client {
    if (!this.client) throw new Error('Hedera client not configured. Check your .env file.');
    return this.client;
  }

  createPaymentTransaction(payerAccountId: string): { txBytes: string; amountHbar: number } {
    const client = this.getClient();
    const nodeId = AccountId.fromString(config.hedera.nodeAccountId);
    const txId = TransactionId.generate(AccountId.fromString(payerAccountId));

    const tx = new TransferTransaction()
      .addHbarTransfer(AccountId.fromString(payerAccountId), new Hbar(-config.payment.amountHbar))
      .addHbarTransfer(this.treasuryId!, new Hbar(config.payment.amountHbar))
      .setTransactionMemo(config.payment.memo)
      .setNodeAccountIds([nodeId])
      .setTransactionId(txId);

    tx.freezeWith(client);

    return {
      txBytes: Buffer.from(tx.toBytes()).toString('hex'),
      amountHbar: config.payment.amountHbar,
    };
  }

  async verifyAndSubmit(signedTxBytesHex: string): Promise<{ valid: boolean; txId: string }> {
    const client = this.getClient();
    const tx = TransferTransaction.fromBytes(Buffer.from(signedTxBytesHex, 'hex'));
    const response = await tx.execute(client);
    const receipt = await response.getReceipt(client);
    const valid = receipt.status.toString() === 'SUCCESS';

    if (!valid) {
      throw new Error(`Transaction failed with status ${receipt.status.toString()}`);
    }

    return { valid, txId: response.transactionId.toString() };
  }
}
