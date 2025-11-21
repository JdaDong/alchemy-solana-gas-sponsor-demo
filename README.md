# Alchemy Solana 燃气赞助演示

## 概述
这个项目演示了在 Solana 区块链上使用 Alchemy 的燃气赞助功能。它包括与 Pump Fun 绑定曲线和 AMM（自动化做市商）客户端交互的脚本，处理代币交易，并利用赞助交易来覆盖费用。

关键组件：
- **contractPumpBondingCurveClient.ts**：通过 Pump Fun 绑定曲线处理代币购买，使用赞助交易。
- **contractPumpAmmClient.ts**：管理 AMM 交互，包括 WSOL 处理和交换,使用赞助交易。
- **contractAtaClient.ts**：创建关联代币账户（ATA），使用赞助费用。
- **client.ts**：基本客户端，用于简单转账,使用赞助交易。
- **config.ts**：连接、密钥和 Alchemy API 的配置。

该项目使用 Solana Web3.js、SPL Token 库和 Pump SDK。

## 先决条件
- Node.js（推荐 v16+）
- 通过 Alchemy 访问 Solana Devnet
- 环境变量：设置一个 `.env` 文件，内容如下：
  ```
  ALCHEMY_API_KEY=your_alchemy_api_key
  POLICY_ID=your_policy_id
  ```
- 管理员密钥对位于 `src/keypairs/admin-key.json`（生成或提供你自己的）。

## 安装
1. 克隆仓库：
   ```
   git clone https://github.com/your-repo/alchemy-solana-gas-sponsor-demo.git
   cd alchemy-solana-gas-sponsor-demo
   ```

2. 安装依赖：
   ```
   npm install
   ```

## 使用
使用 npx tsx 运行脚本：

- 对于绑定曲线交互：
  ```
  npx tsx src/contractPumpBondingCurveClient.ts
  ```

- 对于 AMM 客户端：
  ```
  npx tsx src/contractPumpAmmClient.ts
  ```

- 对于 ATA 创建：
  ```
  npx tsx src/contractAtaClient.ts
  ```

- 基本转账：
  ```
  npx tsx src/client.ts
  ```

这些脚本构建交易、序列化它们，并从 Alchemy 的端点请求费用赞助。

## 工作原理
1. **交易构建**：构建带有代币操作指令的 VersionedTransactions。
2. **序列化**：转换为 base64 以提交 API。
3. **费用赞助**：发送到 Alchemy 的 `alchemy_requestFeePayer` 端点，返回赞助交易。
4. **执行**：将赞助交易发送到网络。

## 依赖
- @solana/web3.js
- @solana/spl-token
- @pump-fun/pump-sdk
- dotenv
- 以及 package.json 中列出的其他依赖。

## 许可证
ISC

更多细节，请参考源代码或联系维护者。