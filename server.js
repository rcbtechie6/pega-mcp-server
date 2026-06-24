const express = require('express');
const app = express();
const PORT = process.env.PORT || 10000;

app.use(express.json());

// Sample Laptop Inventory Mock Data
const laptopInventory = [
    { id: "LNK-001", brand: "Lenovo", model: "ThinkPad X1 Carbon", specs: "Intel i7, 16GB RAM, 512GB SSD", price: "$1,499", status: "In Stock" },
    { id: "APL-002", brand: "Apple", model: "MacBook Pro 14\"", specs: "M3 Pro, 18GB RAM, 512GB SSD", price: "$1,999", status: "In Stock" },
    { id: "DEL-003", brand: "Dell", model: "XPS 13", specs: "Intel i5, 8GB RAM, 256GB SSD", price: "$999", status: "Out of Stock" },
    { id: "HPN-004", brand: "HP", model: "EliteBook 840", specs: "AMD Ryzen 7, 32GB RAM, 1TB SSD", price: "$1,250", status: "In Stock" }
];

// Root endpoint for simple health checking
app.get('/', (req, res) => {
    res.send('Pega MCP Server is running!');
});

// 1. The SSE Connection Endpoint
app.get('/mcp', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Dynamically calculate the host domain for the POST endpoint
    const host = req.headers.host;
    const protocol = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    
    // CRITICAL step: Inform the MCP client (Pega) where to send its POST messages
    res.write(`event: endpoint\ndata: ${protocol}://${host}/messages\n\n`);

    // Keep the stream alive with regular pings
    const keepAlive = setInterval(() => {
        res.write('event: ping\ndata: {}\n\n');
    }, 15000);

    req.on('close', () => {
        clearInterval(keepAlive);
        res.end();
    });
});

// 2. The JSON-RPC Message Handling Endpoint
app.post('/messages', (req, res) => {
    const { jsonrpc, id, method, params } = req.body;

    // Handle Fire-and-Forget Notifications (which have no 'id')
    if (id === undefined) {
        return res.sendStatus(202);
    }

    // A. Handle the handshake "initialize" request
    if (method === 'initialize') {
        return res.json({
            jsonrpc: '2.0',
            id: id,
            result: {
                protocolVersion: '2024-11-05',
                capabilities: {
                    tools: {} // CRITICAL: Tell Pega we support tools!
                },
                serverInfo: {
                    name: 'pega-mcp-server',
                    version: '1.0.0'
                }
            }
        });
    }

    // B. Handle the tool discovery "tools/list" request
    if (method === 'tools/list') {
        return res.json({
            jsonrpc: '2.0',
            id: id,
            result: {
                tools: [
                    {
                        name: 'get_laptop_inventory',
                        description: 'Retrieve a complete inventory list of available corporate laptops, including brand, model, specifications, price, and current stock status.',
                        inputSchema: {
                            type: 'object',
                            properties: {} // No parameters required for this tool
                        }
                    }
                ]
            }
        });
    }

    // C. Handle the tool execution "tools/call" request
    if (method === 'tools/call') {
        if (params && params.name === 'get_laptop_inventory') {
            return res.json({
                jsonrpc: '2.0',
                id: id,
                result: {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(laptopInventory, null, 2)
                        }
                    ]
                }
            });
        }
    }

    // Default fallback for any unhandled methods
    return res.json({
        jsonrpc: '2.0',
        id: id,
        error: {
            code: -32601,
            message: `Method not found: ${method}`
        }
    });
});

app.listen(PORT, () => {
    console.log(`MCP Server live on port ${PORT}`);
});
