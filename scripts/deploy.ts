// @ts-nocheck
import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  const treasuryAddress = process.env.TREASURY_ADDRESS || deployer.address;

  console.log("Deploying contracts with the account:", deployer.address);
  console.log("Using Treasury Address:", treasuryAddress);

  // 1. Deploy FeeRouter
  console.log("Deploying FeeRouter...");
  const FeeRouter = await ethers.getContractFactory("FeeRouter");
  const feeRouter = await FeeRouter.deploy(treasuryAddress);
  await feeRouter.waitForDeployment();
  console.log(`FeeRouter deployed to: ${await feeRouter.getAddress()}`);

  // 2. Deploy GeohashEscrow
  console.log("Deploying GeohashEscrow contract...");
  const Escrow = await ethers.getContractFactory("GeohashEscrow");
  const escrow = await Escrow.deploy(treasuryAddress);
  await escrow.waitForDeployment();
  console.log(`GeohashEscrow deployed to: ${await escrow.getAddress()}`);
}

main().catch((error) => {
  console.error("Deployment failed:", error);
  process.exitCode = 1;
});
