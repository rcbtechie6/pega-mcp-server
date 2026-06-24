const express = require('express');
const app = express();
const PORT = process.env.PORT || 10000;

app.use(express.json());
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, mcp-session-id');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

// ── Data ───────────────────────────────────────────────────────────

const laptopInventory = [
    { id: "DEL-001", brand: "Dell", model: "Latitude 11", specs: "Intel i5, 8GB RAM, 256GB SSD", price: "$899", status: "In Stock", quantity: 5 },
    { id: "DEL-002", brand: "Dell", model: "XPS 13", specs: "Intel i7, 16GB RAM, 512GB SSD", price: "$1,299", status: "In Stock", quantity: 3 },
    { id: "HPN-001", brand: "HP", model: "ProBook 3", specs: "Intel i5, 8GB RAM, 256GB SSD", price: "$799", status: "In Stock", quantity: 7 },
    { id: "HPN-002", brand: "HP", model: "EliteBook 840", specs: "AMD Ryzen 7, 32GB RAM, 1TB SSD", price: "$1,250", status: "In Stock", quantity: 4 },
    { id: "LNK-001", brand: "Lenovo", model: "ThinkPad X1 Carbon", specs: "Intel i7, 16GB RAM, 512GB SSD", price: "$1,499", status: "In Stock", quantity: 6 },
    { id: "APL-001", brand: "Apple", model: "MacBook Pro 14", specs: "M3 Pro, 18GB RAM, 512GB SSD", price: "$1,999", status: "Out of Stock", quantity: 0 }
];

const employeeAssets = [
    { employeeId: "EMP-001", name: "John Smith", department: "Engineering", assignedLaptop: "DEL-001", laptopModel: "Dell Latitude 11", assignedDate: "2024-01-15", status: "Active" },
    { employeeId: "EMP-002", name: "Sarah Johnson", department: "HR", assignedLaptop: "HPN-001", laptopModel: "HP ProBook 3", assignedDate: "2024-02-20", status: "Active" },
    { employeeId: "EMP-003", name: "Mike Williams", department: "Finance", assignedLaptop: "LNK-001", laptopModel: "Lenovo ThinkPad X1", assignedDate: "2023-11-10", status: "Active" },
    { employeeId: "EMP-004", name: "Emily Davis", department: "Marketing", assignedLaptop: "APL-001", laptopModel: "Apple MacBook Pro 14", assignedDate: "2024-03-05", status: "Active" },
    { employeeId: "EMP-005", name: "Robert Brown", department: "Engineering", assignedLaptop: "DEL-002", laptopModel: "Dell XPS 13", assignedDate: "2024-01-28", status: "Active" },
    { employeeId: "EMP-006", name: "Lisa Wilson", department: "IT", assignedLaptop: null, laptopModel: null, assignedDate: null, status: "No Asset Assigned" }
];

// ── Tools Definition ───────────────────────────────────────────────

const tools = [
    {
        name: "get_laptop_inventory",
        description: "Returns the full list of laptops in inventory including brand, model, specs, price, stock status and quantity.",
        inputSchema: { type: "object", properties: {} }
    },
    {
        name: "get_employee_assets",
        description: "Returns IT asset assignments for all employees including employee name, department, assigned laptop and assignment date.",
        inputSchema: { type: "object", properties: {} }
    }
];

// ── MCP Logic ──────────────────────────────────────────────────────

function handleMCPRequest(body) {
    const { id, method, params } = body;

    if (method === 'initialize') {
        return {
            jsonrpc: '2.0', id,
            result: {
                protocolVersion: '2025-03-26',
                capabilities: { tools: { listChanged: false } },
                serverInfo: { name: 'pega-it-mcp-server', version: '1.0.0' }
            }
        };
    }

    if (method === 'notifications/initialized') {
        return null; // no response for notifications
    }

    if (method === 'tools/list') {
        return {
            jsonrpc: '2.0', id,
            result: { tools }
        };
    }

    if (method === 'tools/call') {
        const toolName = params?.name;

        if (toolName === 'get_laptop_inventory') {
            return {
                jsonrpc: '2.0', id,
                result: {
                    content: [{
                        type: 'text',
                        text: JSON.stringify({
                            summary: `Total ${laptopInventory.length} laptops. In Stock: ${laptopInventory.filter(l => l.status === 'In Stock').length}`,
                            inventory: laptopInventory
                        }, null, 2)
                    }]
                }
            };
        }

        if (toolName === 'get_employee_assets') {
            return {
                jsonrpc: '2.0', id,
                result: {
                    content: [{
                        type: 'text',
                        text: JSON.stringify({
                            summary: `Total ${employeeAssets.length} employees. Assets assigned: ${employeeAssets.filter(e => e.assignedLaptop).length}`,
                            assets: employeeAssets
                        }, null, 2)
                    }]
                }
            };
        }

        return {
            jsonrpc: '2.0', id,
            error: { code: -32601, message: `Unknown tool: ${toolName}` }
        };
    }

    // Unknown method fallback
    return {
        jsonrpc: '2.0', id: id || null,
        error: { code: -32601, message: `Method not found: ${method}` }
    };
}

// ── Routes ─────────────────────────────────────────────────────────

app.get('/', (req, res) => {
    res.send('Pega IT MCP Server is running!');
});

// SSE endpoint — Pega connects here first
app.get('/mcp', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const protocol = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
    const host = req.headers.host;
    const messagesUrl = `https://pega-mcp-server-gkru.onrender.com/messages`;

    // Tell Pega: send your JSON-RPC POST calls to /messages
    res.write(`event: endpoint\ndata: ${messagesUrl}\n\n`);

    const keepAlive = setInterval(() => {
        res.write(': ping\n\n');
    }, 15000);

    req.on('close', () => {
        clearInterval(keepAlive);
    });
});

// POST endpoint — Pega sends all JSON-RPC calls here
app.post('/messages', (req, res) => {
    const body = req.body;

    // Handle notification (no id field) — just acknowledge
    if (body.id === undefined || body.id === null) {
        return res.sendStatus(202);
    }

    const response = handleMCPRequest(body);

    if (response === null) {
        return res.sendStatus(202);
    }

    return res.status(200).json(response);
});

app.listen(PORT, () => {
    console.log(`Pega IT MCP Server running on port ${PORT}`);
});
