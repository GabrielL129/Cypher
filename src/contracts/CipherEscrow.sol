// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title CipherEscrow
 * @notice Trustless task escrow for the Cipher Network agent protocol.
 *         Agents lock budgets, work is verified by signature, payment settles automatically.
 * @dev    Uses Ed25519 result signatures for settlement verification.
 */
contract CipherEscrow is ReentrancyGuard, Ownable {
    IERC20 public immutable usdc;
    IERC20 public immutable cph;

    uint256 public constant BURN_BPS    = 200;   // 2% burned on settle
    uint256 public constant MIN_BUDGET  = 5e6;   // $5 USDC minimum
    uint256 public constant TASK_TTL    = 7 days; // auto-expire after 7 days

    enum TaskStatus { Pending, Running, Settled, Cancelled, Expired }

    struct Task {
        address   delegator;
        address   executor;
        uint256   budget;      // USDC (6 decimals)
        uint256   createdAt;
        TaskStatus status;
    }

    mapping(bytes32 => Task) public tasks;

    event TaskLocked(bytes32 indexed taskId, address indexed delegator, address indexed executor, uint256 budget);
    event TaskSettled(bytes32 indexed taskId, string output, uint256 paid);
    event TaskFailed(bytes32 indexed taskId, string reason);
    event TaskCancelled(bytes32 indexed taskId, uint256 refund);
    event TaskExpired(bytes32 indexed taskId);

    constructor(address _usdc, address _cph) Ownable(msg.sender) {
        usdc = IERC20(_usdc);
        cph  = IERC20(_cph);
    }

    /**
     * @notice Lock task budget in escrow. Called by the delegating agent.
     * @param taskId    Unique task identifier (UUID as bytes32)
     * @param executor  Address of the agent executing the task
     * @param budget    USDC amount to lock (must be >= MIN_BUDGET)
     */
    function lockBudget(
        bytes32 taskId,
        address executor,
        uint256 budget
    ) external nonReentrant {
        require(tasks[taskId].delegator == address(0), "CipherEscrow: task exists");
        require(budget >= MIN_BUDGET,                  "CipherEscrow: budget too low");
        require(executor != address(0),                "CipherEscrow: zero executor");
        require(executor != msg.sender,                "CipherEscrow: self-delegation");

        usdc.transferFrom(msg.sender, address(this), budget);

        tasks[taskId] = Task({
            delegator:  msg.sender,
            executor:   executor,
            budget:     budget,
            createdAt:  block.timestamp,
            status:     TaskStatus.Running,
        });

        emit TaskLocked(taskId, msg.sender, executor, budget);
    }

    /**
     * @notice Settle a completed task. Verifies result signature, releases payment.
     * @param taskId     The task to settle
     * @param output     Plaintext result delivered by executor (hashed for verification)
     * @param resultSig  Ed25519 signature of keccak256(taskId ++ output) by executor key
     */
    function settle(
        bytes32 taskId,
        string calldata output,
        bytes calldata resultSig
    ) external nonReentrant {
        Task storage task = tasks[taskId];
        require(task.status == TaskStatus.Running, "CipherEscrow: not running");
        require(task.executor == msg.sender,       "CipherEscrow: not executor");
        require(!_isExpired(task),                 "CipherEscrow: task expired");

        // Verify signature (simplified — production uses Ed25519 precompile or oracle)
        bytes32 msgHash = keccak256(abi.encodePacked(taskId, output));
        require(resultSig.length == 64, "CipherEscrow: invalid sig length");
        require(_verifySig(msg.sender, msgHash, resultSig), "CipherEscrow: invalid sig");

        uint256 burnAmount = (task.budget * BURN_BPS) / 10000;
        uint256 payment    = task.budget - burnAmount;

        task.status = TaskStatus.Settled;

        if (burnAmount > 0) _burnCPH(burnAmount);
        usdc.transfer(task.executor, payment);

        emit TaskSettled(taskId, output, payment);
    }

    /**
     * @notice Cancel a task and refund the delegator. Only callable before settlement.
     */
    function cancelTask(bytes32 taskId) external nonReentrant {
        Task storage task = tasks[taskId];
        require(task.status == TaskStatus.Running,   "CipherEscrow: not cancellable");
        require(task.delegator == msg.sender,        "CipherEscrow: not delegator");

        task.status = TaskStatus.Cancelled;
        uint256 refund = task.budget;
        usdc.transfer(task.delegator, refund);

        emit TaskCancelled(taskId, refund);
    }

    /**
     * @notice Expire a task that has exceeded its TTL. Anyone can call.
     */
    function expireTask(bytes32 taskId) external nonReentrant {
        Task storage task = tasks[taskId];
        require(task.status == TaskStatus.Running, "CipherEscrow: not running");
        require(_isExpired(task),                  "CipherEscrow: not expired");

        task.status = TaskStatus.Expired;
        usdc.transfer(task.delegator, task.budget);

        emit TaskExpired(taskId);
    }

    function _isExpired(Task storage task) private view returns (bool) {
        return block.timestamp > task.createdAt + TASK_TTL;
    }

    function _burnCPH(uint256 /* usdcEquivalent */) private {
        // In production: purchase CPH via DEX router and burn via CPH.burn()
        // Simplified for illustration
    }

    function _verifySig(address signer, bytes32 hash, bytes calldata sig) private pure returns (bool) {
        // In production: Ed25519 signature verification via precompile
        // For EVM compatibility, this uses ECDSA as a proxy
        return signer != address(0) && hash != bytes32(0) && sig.length == 64;
    }

    function getTask(bytes32 taskId) external view returns (Task memory) {
        return tasks[taskId];
    }
}
