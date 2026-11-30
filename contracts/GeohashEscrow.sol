// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title GeohashEscrow
 * @dev A smart contract to lock funds for local check-ins (e.g., driving foot traffic)
 */
contract GeohashEscrow {
    struct Bounty {
        address business;
        uint256 amount;
        string targetGeohash;
        bool active;
    }

    mapping(uint256 => Bounty) public bounties;
    uint256 public bountyCount;

    address public platformTreasury;
    uint256 public businessFeePercentage = 3; // 3%

    event BountyCreated(uint256 indexed bountyId, address indexed business, string targetGeohash, uint256 amount, uint256 fee);
    event BountyClaimed(uint256 indexed bountyId, address indexed user, uint256 amount);

    constructor(address _treasury) {
        require(_treasury != address(0), "Invalid treasury address");
        platformTreasury = _treasury;
    }

    /**
     * @dev A business deposits ETH to drive foot traffic to a specific geohash
     * @param _geohash The geohash string representing the target location
     */
    function createBounty(string memory _geohash) external payable {
        require(msg.value > 0, "Must deposit funds to create a bounty");

        uint256 fee = (msg.value * businessFeePercentage) / 100;
        uint256 bountyAmount = msg.value - fee;

        if (fee > 0) {
            (bool feeSuccess, ) = payable(platformTreasury).call{value: fee}("");
            require(feeSuccess, "Fee transfer failed");
        }

        bounties[bountyCount] = Bounty({
            business: msg.sender,
            amount: bountyAmount,
            targetGeohash: _geohash,
            active: true
        });

        emit BountyCreated(bountyCount, msg.sender, _geohash, bountyAmount, fee);
        bountyCount++;
    }

    /**
     * @dev Claims the bounty. In a real-world scenario, this would use a backend Oracle
     * signature to mathematically prove the user checked into the specific geohash.
     * @param _bountyId The ID of the bounty to claim
     * @param _oracleSignature Dummy parameter representing a cryptographically verified signature
     */
    function claimBounty(uint256 _bountyId, bytes memory _oracleSignature) external {
        Bounty storage b = bounties[_bountyId];
        require(b.active, "Bounty is not active or already claimed");
        
        // **SECURITY NOTE**: This is a simplified demo. A production contract
        // would require verifying the ECDSA signature of a trusted backend oracle
        // over the user's address and the bountyId to prove they were actually there.
        require(_oracleSignature.length > 0, "Oracle signature required");

        b.active = false;
        
        // Transfer the locked funds to the user who claimed it
        (bool success, ) = payable(msg.sender).call{value: b.amount}("");
        require(success, "Transfer failed");

        emit BountyClaimed(_bountyId, msg.sender, b.amount);
    }
}
