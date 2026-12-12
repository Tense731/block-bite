// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title FoodOrder
 * @notice Decentralized escrow contract for the BlockBite food ordering system.
 *         Customers send ETH with their order; funds are held in escrow until the
 *         restaurant marks the order as delivered. If cancelled, the customer is
 *         refunded automatically by the contract.
 *
 * @dev    Built for the BlockBite final year project.
 */
contract FoodOrder {

    // ----- State -----

    address public owner;       // restaurant address (deployer)
    uint256 public orderCount;  // running id counter

    enum Status { Pending, Confirmed, Delivered, Cancelled }

    struct Order {
        uint256 id;
        address customer;
        uint256 amount;     // wei sent
        string  orderRef;   // off-chain Firestore order doc id
        Status  status;
        uint256 createdAt;
    }

    mapping(uint256 => Order) public orders;
    mapping(address => uint256[]) private customerOrders;

    // ----- Events -----

    event OrderPlaced(
        uint256 indexed orderId,
        address indexed customer,
        uint256 amount,
        string orderRef
    );
    event OrderConfirmed(uint256 indexed orderId);
    event OrderDelivered(uint256 indexed orderId, uint256 amount);
    event OrderCancelled(uint256 indexed orderId, uint256 refundAmount);

    // ----- Modifiers -----

    modifier onlyOwner() {
        require(msg.sender == owner, "FoodOrder: only owner");
        _;
    }

    modifier orderExists(uint256 _orderId) {
        require(orders[_orderId].id != 0, "FoodOrder: order not found");
        _;
    }

    // ----- Constructor -----

    constructor() {
        owner = msg.sender;
    }

    // ----- Customer Actions -----

    /**
     * @notice Place a new order. Sends ETH into escrow.
     * @param  _orderRef Off-chain reference (e.g. Firestore document id).
     * @return orderId The new order id.
     */
    function placeOrder(string calldata _orderRef)
        external
        payable
        returns (uint256)
    {
        require(msg.value > 0, "FoodOrder: payment required");

        orderCount += 1;
        uint256 newId = orderCount;

        orders[newId] = Order({
            id:        newId,
            customer:  msg.sender,
            amount:    msg.value,
            orderRef:  _orderRef,
            status:    Status.Pending,
            createdAt: block.timestamp
        });

        customerOrders[msg.sender].push(newId);

        emit OrderPlaced(newId, msg.sender, msg.value, _orderRef);
        return newId;
    }

    // ----- Owner / Restaurant Actions -----

    /// @notice Restaurant accepts the order. No funds released yet.
    function confirmOrder(uint256 _orderId)
        external
        onlyOwner
        orderExists(_orderId)
    {
        Order storage o = orders[_orderId];
        require(o.status == Status.Pending, "FoodOrder: not pending");
        o.status = Status.Confirmed;
        emit OrderConfirmed(_orderId);
    }

    /// @notice Mark order as delivered and release escrowed funds to the owner.
    function markDelivered(uint256 _orderId)
        external
        onlyOwner
        orderExists(_orderId)
    {
        Order storage o = orders[_orderId];
        require(o.status == Status.Confirmed, "FoodOrder: must be confirmed first");
        o.status = Status.Delivered;

        uint256 amount = o.amount;
        (bool sent, ) = payable(owner).call{value: amount}("");
        require(sent, "FoodOrder: transfer failed");

        emit OrderDelivered(_orderId, amount);
    }

    // ----- Shared (customer or owner) -----

    /**
     * @notice Cancel the order. Customer or owner can call.
     *         Funds are refunded to the customer automatically.
     *         Only allowed before delivery.
     */
    function cancelOrder(uint256 _orderId)
        external
        orderExists(_orderId)
    {
        Order storage o = orders[_orderId];
        require(
            msg.sender == o.customer || msg.sender == owner,
            "FoodOrder: not authorized"
        );
        require(
            o.status == Status.Pending || o.status == Status.Confirmed,
            "FoodOrder: cannot cancel"
        );

        o.status = Status.Cancelled;
        uint256 refund = o.amount;

        (bool sent, ) = payable(o.customer).call{value: refund}("");
        require(sent, "FoodOrder: refund failed");

        emit OrderCancelled(_orderId, refund);
    }

    // ----- Read helpers -----

    /// @notice Returns the full order struct (handy for the frontend).
    function getOrder(uint256 _orderId)
        external
        view
        orderExists(_orderId)
        returns (Order memory)
    {
        return orders[_orderId];
    }

    /// @notice Returns array of order ids for a given customer.
    function getCustomerOrders(address _customer)
        external
        view
        returns (uint256[] memory)
    {
        return customerOrders[_customer];
    }

    /// @notice Returns the total ETH currently held in escrow.
    function escrowBalance() external view returns (uint256) {
        return address(this).balance;
    }
}
