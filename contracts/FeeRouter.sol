// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title FeeRouter
 * @dev A simple routing contract that automatically deducts a platform fee from peer-to-peer tips.
 */
contract FeeRouter {
    address public platformTreasury;
    uint256 public platformFeePercentage = 2; // Default to 2% fee

    event TipSent(address indexed sender, address indexed recipient, uint256 amount, uint256 fee);

    constructor(address _treasury) {
        require(_treasury != address(0), "Invalid treasury address");
        platformTreasury = _treasury;
    }

    /**
     * @dev Allows the current treasury to assign a new treasury address.
     */
    function setTreasury(address _newTreasury) external {
        require(msg.sender == platformTreasury, "Only current treasury can update");
        require(_newTreasury != address(0), "Invalid treasury address");
        platformTreasury = _newTreasury;
    }

    /**
     * @dev Updates the platform fee. Capped at 10% to prevent abuse.
     */
    function setFeePercentage(uint256 _newFee) external {
        require(msg.sender == platformTreasury, "Only treasury can update");
        require(_newFee <= 10, "Fee cannot exceed 10%");
        platformFeePercentage = _newFee;
    }

    /**
     * @dev Routes a tip to the recipient while deducting the platform fee.
     * @param _recipient The address of the user receiving the tip.
     */
    function sendTip(address _recipient) external payable {
        require(msg.value > 0, "Amount must be greater than 0");
        require(_recipient != address(0), "Invalid recipient");
        
        uint256 fee = (msg.value * platformFeePercentage) / 100;
        uint256 payout = msg.value - fee;

        // Route the fee to the platform treasury
        if (fee > 0) {
            (bool feeSuccess, ) = payable(platformTreasury).call{value: fee}("");
            require(feeSuccess, "Fee transfer failed");
        }

        // Route the remaining payout to the recipient
        (bool payoutSuccess, ) = payable(_recipient).call{value: payout}("");
        require(payoutSuccess, "Payout transfer failed");

        emit TipSent(msg.sender, _recipient, payout, fee);
    }
}
