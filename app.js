const express = require("express");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(express.json());

// Temporary in-memory order storage
let orders = [];

let nextOrderId = 1;

// Allowed order statuses
const allowedStatuses = [
    "pending",
    "confirmed",
    "shipped",
    "delivered",
    "cancelled"
];

// Health check
app.get("/", (req, res) => {
    res.json({
        message: "Nisbuy Order Service is running",
        status: "healthy"
    });
});

// Get all orders
app.get("/orders", (req, res) => {
    res.json(orders);
});

// Get order by ID
app.get("/orders/:id", (req, res) => {
    const id = Number(req.params.id);

    const order = orders.find(o => o.id === id);

    if (!order) {
        return res.status(404).json({
            message: "Order not found"
        });
    }

    res.json(order);
});

// Create new order
app.post("/orders", (req, res) => {
    const { customerName, items } = req.body;

    // Validate customer name
    if (
        typeof customerName !== "string" ||
        customerName.trim() === ""
    ) {
        return res.status(400).json({
            message: "Valid customerName is required"
        });
    }

    // Validate items array
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            message: "Order must contain at least one item"
        });
    }

    // Validate every item
    for (const item of items) {
        if (
            !Number.isInteger(item.productId) ||
            item.productId <= 0 ||
            !Number.isInteger(item.quantity) ||
            item.quantity <= 0 ||
            typeof item.productName !== "string" ||
            item.productName.trim() === "" ||
            typeof item.price !== "number" ||
            !Number.isFinite(item.price) ||
            item.price <= 0
        ) {
            return res.status(400).json({
                message: "Invalid order item. Each item must contain a valid productId, productName, price and positive quantity."
            });
        }
    }

    // Calculate total amount
    const totalAmount = items.reduce((total, item) => {
        return total + (item.price * item.quantity);
    }, 0);

    // Create order
    const newOrder = {
        id: nextOrderId++,
        customerName: customerName.trim(),
        items,
        totalAmount: Number(totalAmount.toFixed(2)),
        status: "pending",
        createdAt: new Date().toISOString()
    };

    orders.push(newOrder);

    res.status(201).json({
        message: "Order created successfully",
        order: newOrder
    });
});

// Update order status
app.patch("/orders/:id/status", (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    const order = orders.find(o => o.id === id);

    if (!order) {
        return res.status(404).json({
            message: "Order not found"
        });
    }

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            message: "Invalid status",
            allowedStatuses
        });
    }

    order.status = status;
    order.updatedAt = new Date().toISOString();

    res.json({
        message: "Order status updated successfully",
        order
    });
});

// Delete order
app.delete("/orders/:id", (req, res) => {
    const id = Number(req.params.id);

    const orderExists = orders.some(o => o.id === id);

    if (!orderExists) {
        return res.status(404).json({
            message: "Order not found"
        });
    }

    orders = orders.filter(o => o.id !== id);

    res.json({
        message: "Order deleted successfully"
    });
});

// Handle unknown endpoints
app.use((req, res) => {
    res.status(404).json({
        message: "Endpoint not found"
    });
});

// Handle invalid JSON
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({
            message: "Invalid JSON request body"
        });
    }

    next(err);
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nisbuy Order Service running on port ${PORT}`);
});
