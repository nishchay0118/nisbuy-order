
const express = require("express");

const app = express();

app.use(express.json());

const PORT = process.env.PORT || 4000;
const INVENTORY_URL =
  process.env.INVENTORY_URL || "http://localhost:3000";

// Temporary in-memory order storage
let orders = [];
let nextOrderId = 1;

// Health check
app.get("/", (req, res) => {
  res.json({
    service: "Nisbuy Order Service",
    status: "running"
  });
});

// Get all orders
app.get("/orders", (req, res) => {
  res.json(orders);
});

// Get order by ID
app.get("/orders/:id", (req, res) => {
  const order = orders.find(
    o => o.id === Number(req.params.id)
  );

  if (!order) {
    return res.status(404).json({
      message: "Order not found"
    });
  }

  res.json(order);
});

// Create order with Inventory integration
app.post("/orders", async (req, res) => {
  try {
    const { customerName, items } = req.body;

    if (
      !customerName ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return res.status(400).json({
        message: "Customer name and order items are required"
      });
    }

    // Validate and combine duplicate product IDs
    const quantities = new Map();

    for (const item of items) {
      const productId = Number(item.productId);
      const quantity = Number(item.quantity);

      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isInteger(quantity) ||
        quantity <= 0
      ) {
        return res.status(400).json({
          message: "Each item must have a valid productId and positive quantity"
        });
      }

      quantities.set(
        productId,
        (quantities.get(productId) || 0) + quantity
      );
    }

    // Fetch actual product details from Inventory
    const verifiedItems = [];

    for (const [productId, quantity] of quantities) {
      const response = await fetch(
        `${INVENTORY_URL}/products/${productId}`
      );

      if (response.status === 404) {
        return res.status(404).json({
          message: `Product ${productId} not found`
        });
      }

      if (!response.ok) {
        throw new Error(
          `Inventory returned HTTP ${response.status}`
        );
      }

      const product = await response.json();

      if (product.stock < quantity) {
        return res.status(400).json({
          message: `Insufficient stock for ${product.name}`,
          availableStock: product.stock,
          requestedQuantity: quantity
        });
      }

      verifiedItems.push({
        productId,
        productName: product.name,
        price: product.price,
        quantity,
        oldStock: product.stock,
        newStock: product.stock - quantity
      });
    }

    // Update Inventory stock
    const updatedItems = [];

    for (const item of verifiedItems) {
      const response = await fetch(
        `${INVENTORY_URL}/products/${item.productId}/stock`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            stock: item.newStock
          })
        }
      );

      if (!response.ok) {
        throw new Error(
          `Failed to update stock for ${item.productName}: HTTP ${response.status}`
        );
      }

      updatedItems.push(item);
    }

    // Save order only after stock updates succeed
    const orderItems = verifiedItems.map(item => ({
      productId: item.productId,
      productName: item.productName,
      price: item.price,
      quantity: item.quantity
    }));

    const totalAmount = orderItems.reduce(
      (total, item) =>
        total + item.price * item.quantity,
      0
    );

    const order = {
      id: nextOrderId++,
      customerName,
      items: orderItems,
      totalAmount,
      status: "pending",
      createdAt: new Date()
    };

    orders.push(order);

    res.status(201).json({
      message: "Order created successfully and inventory updated",
      order
    });

  } catch (error) {
    console.error("Order creation error:", error);

    res.status(502).json({
      message: "Order could not be completed",
      error: error.message
    });
  }
});

// Update order status
app.patch("/orders/:id/status", (req, res) => {
  const order = orders.find(
    o => o.id === Number(req.params.id)
  );

  if (!order) {
    return res.status(404).json({
      message: "Order not found"
    });
  }

  const allowedStatuses = [
    "pending",
    "confirmed",
    "shipped",
    "delivered",
    "cancelled"
  ];

  const { status } = req.body;

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({
      message: "Invalid order status"
    });
  }

  order.status = status;

  res.json({
    message: "Order status updated",
    order
  });
});

// Delete order
app.delete("/orders/:id", (req, res) => {
  const index = orders.findIndex(
    o => o.id === Number(req.params.id)
  );

  if (index === -1) {
    return res.status(404).json({
      message: "Order not found"
    });
  }

  const deletedOrder = orders.splice(index, 1)[0];

  res.json({
    message: "Order deleted successfully",
    order: deletedOrder
  });
});

// Handle invalid JSON and other errors
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400) {
    return res.status(400).json({
      message: "Invalid JSON request body"
    });
  }

  console.error(err);

  res.status(500).json({
    message: "Internal server error"
  });
});

app.listen(PORT, () => {
  console.log(`Nisbuy Order Service running on port ${PORT}`);
  console.log(`Inventory URL: ${INVENTORY_URL}`);
});

