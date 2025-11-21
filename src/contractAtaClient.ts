import {
  VersionedTransaction,
  SystemProgram,
  TransactionMessage,
  PublicKey,
  LAMPORTS_PER_SOL,
  Transaction,
} from "@solana/web3.js";
import { connection, AlchemyFeePayerResponse, admin } from "./config";
import {
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import * as dotenv from "dotenv";
dotenv.config();

async function main() {
  console.log("Script started ✅");

  const mint = new PublicKey("HzGCGbs5K2ZW1WF1y8KPRMRZ7U7K3u65hNFeUbeGN9m");

  const ataAddress = await getAssociatedTokenAddress(
    mint,
    admin.publicKey,
    false,
    TOKEN_2022_PROGRAM_ID,
  );

  // owner = token 持有人 (不是 Mint)
  const ataIx = createAssociatedTokenAccountInstruction(
    new PublicKey(
      // Placeholder: Set this to an address different than any other address included in the tx, will be replaced by alchemy's feePayer
      "Amh6quo1FcmL16Qmzdugzjq3Lv1zXzTW7ktswyLDzits",
    ), // 谁付费 → 必须 signer
    ataAddress, // 你提前计算好的 ATA (可用 getAssociatedTokenAddress)
    admin.publicKey, // token owner
    mint, // token mint
    TOKEN_2022_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );

  const instructions = [ataIx];

  const { blockhash } = await connection.getLatestBlockhash();

  const message = new TransactionMessage({
    payerKey: new PublicKey(
      // Placeholder: Set this to an address different than any other address included in the tx, will be replaced by alchemy's feePayer
      "Amh6quo1FcmL16Qmzdugzjq3Lv1zXzTW7ktswyLDzits",
    ),
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message();

  const transaction = new VersionedTransaction(message);
  const serializedTx = Buffer.from(transaction.serialize()).toString("base64");

  console.log("serializedTx: ", serializedTx);

  const url = `https://solana-devnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: 1,
      jsonrpc: "2.0",
      method: "alchemy_requestFeePayer",
      params: [
        {
          policyId: process.env.POLICY_ID,
          serializedTransaction: serializedTx,
        },
      ],
    }),
  });

  console.log("response: ", response);

  const data = (await response.json()) as AlchemyFeePayerResponse;
  const sponsoredSerializedTransaction = data.result?.serializedTransaction;
  console.log(
    "sponsoredSerializedTransaction: ",
    sponsoredSerializedTransaction,
  );

  if (!sponsoredSerializedTransaction) {
    throw new Error("No serializedTransaction found in sponsor response");
  }

  // ✅ base64 → Buffer
  const rawTx = Buffer.from(sponsoredSerializedTransaction, "base64");

  const signature = await connection.sendRawTransaction(rawTx);
  console.log("signature: ", signature);

  return serializedTx;
}

// Export the serializedTx for potential external use
export let serializedTx: string;

main()
  .then((tx) => {
    serializedTx = tx;
  })
  .catch((error) => {
    console.error("Error in main function:", error);
  });
