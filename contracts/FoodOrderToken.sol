// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20}    from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title FoodOrderToken
 * @notice ERC-20 (BEP-20) variant of FoodOrder. Customers pay with a fixed
 *         token (e.g. USDT on BSC) instead of native currency. Funds are held
 *         in escrow until the restaurant marks the order delivered.
 */
contract FoodOrderToken {
    using SafeERC20 for IERC20;

    address public owner;
    IERC20  public immutable token;
    uint256 public orderCount;

    enum Status { Pending, Confirmed, Delivered, Cancelled }

    struct Order {
        uint256 id;
        address customer;
        uint256 amount;     // token raw units (USDT on BSC = 18 decimals)
        string  orderRef;
        Status  status;
        uint256 createdAt;
    }

    mapping(uint256 => Order) public orders;
    mapping(address => uint256[]) private customerOrders;

    event OrderPlaced(
        uint256 indexed orderId,
        address indexed customer,
        uint256 amount,
        string  orderRef
    );
    event OrderConfirmed(uint256 indexed orderId);
    event OrderDelivered(uint256 indexed orderId, uint256 amount);
    event OrderCancelled(uint256 indexed orderId, uint256 refundAmount);

    modifier onlyOwner() {
        require(msg.sender == owner, "FoodOrderToken: only owner");
        _;
    }

    modifier orderExists(uint256 _orderId) {
        require(orders[_orderId].id != 0, "FoodOrderToken: order not found");
        _;
    }

    constructor(address _token) {
        require(_token != address(0), "FoodOrderToken: zero token");
        owner = msg.sender;
        token = IERC20(_token);
    }

    /**
     * @notice Place a new order. Customer must have already approved
     *         the contract to spend `_amount` of `token`.
     */
    function placeOrder(string calldata _orderRef, uint256 _amount)
        external
        returns (uint256)
    {
        require(_amount > 0, "FoodOrderToken: payment required");

        orderCount += 1;
        uint256 newId = orderCount;

        orders[newId] = Order({
            id:        newId,
            customer:  msg.sender,
            amount:    _amount,
            orderRef:  _orderRef,
            status:    Status.Pending,
            createdAt: block.timestamp
        });

        customerOrders[msg.sender].push(newId);

        token.safeTransferFrom(msg.sender, address(this), _amount);

        emit OrderPlaced(newId, msg.sender, _amount, _orderRef);
        return newId;
    }

    function confirmOrder(uint256 _orderId)
        external
        onlyOwner
        orderExists(_orderId)
    {
        Order storage o = orders[_orderId];
        require(o.status == Status.Pending, "FoodOrderToken: not pending");
        o.status = Status.Confirmed;
        emit OrderConfirmed(_orderId);
    }

    function markDelivered(uint256 _orderId)
        external
        onlyOwner
        orderExists(_orderId)
    {
        Order storage o = orders[_orderId];
        require(o.status == Status.Confirmed, "FoodOrderToken: must be confirmed first");
        o.status = Status.Delivered;

        uint256 amount = o.amount;
        token.safeTransfer(owner, amount);

        emit OrderDelivered(_orderId, amount);
    }

    function cancelOrder(uint256 _orderId)
        external
        orderExists(_orderId)
    {
        Order storage o = orders[_orderId];
        require(
            msg.sender == o.customer || msg.sender == owner,
            "FoodOrderToken: not authorized"
        );
        require(
            o.status == Status.Pending || o.status == Status.Confirmed,
            "FoodOrderToken: cannot cancel"
        );

        o.status = Status.Cancelled;
        uint256 refund = o.amount;
        token.safeTransfer(o.customer, refund);

        emit OrderCancelled(_orderId, refund);
    }

    function getOrder(uint256 _orderId)
        external
        view
        orderExists(_orderId)
        returns (Order memory)
    {
        return orders[_orderId];
    }

    function getCustomerOrders(address _customer)
        external
        view
        returns (uint256[] memory)
    {
        return customerOrders[_customer];
    }

    function escrowBalance() external view returns (uint256) {
        return token.balanceOf(address(this));
    }
}
