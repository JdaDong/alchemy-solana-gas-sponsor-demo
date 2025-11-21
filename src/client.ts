import {
  VersionedTransaction,
  SystemProgram,
  TransactionMessage,
  PublicKey,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import { connection, AlchemyFeePayerResponse, admin } from "./config";
import * as dotenv from "dotenv";
dotenv.config();

async function main() {
  console.log("Script started ✅");
  const instructions = [
    SystemProgram.transfer({
      fromPubkey: admin.publicKey,
      toPubkey: new PublicKey("GPGrtkYGz7cfhsvT79fzRr6HjVpLkTdNrCjtt16g1KQn"),
      lamports: 0.000001 * LAMPORTS_PER_SOL,
    }),
  ];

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

  const tx = VersionedTransaction.deserialize(
    Buffer.from(sponsoredSerializedTransaction, "base64"),
  );
  tx.sign([admin]);

  const signature = await connection.sendRawTransaction(tx.serialize());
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
