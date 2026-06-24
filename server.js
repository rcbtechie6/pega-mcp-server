const express = require('express');
const app = express();
app.use(express.json());

let clients = [];

// Secure streaming connection endpoint for Pega
app.get('/mcp', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const clientId = Date.now();
    clients.push({ id: clientId, res });
    console.log(`[MCP] Pega connected. Active sessions: ${clients.length}`);

    res.write('event: ping\ndata: {}\n\n');

    req.on('close', () => {
        clients = clients.filter(c => c.id !== clientId);
        console.log(`[MCP] Pega disconnected. Active sessions: ${clients.length}`);
    });
});

// Handles tool discovery and actions from Pega
app.post('/messages', (req, res) => {
    if (req.body.method === 'tools/list') {
        return res.json({
            jsonrpc: '2.0',
            id: req.body.id,
            result: {
                tools: [{
                    name: 'get_laptop_inventory',
                    description: 'Returns the current available IT laptop inventory data.',
                    inputSchema: { type: 'object', properties: {} }
                }]
            }
        });
    }

    if (req.body.method === 'tools/call' && req.body.params?.name === 'get_laptop_inventory') {
        return res.json({
            jsonrpc: '2.0',
            id: req.body.id,
            result: {
                content: [{
                    type: 'text',
                    text: 'Available Laptop Inventory:\n1. MacBook Pro 14" (M3) - 5 units\n2. Dell XPS 15 - 3 units\n3. Lenovo ThinkPad T14 - 8 units'
                }]
            }
        });
    }

    res.json({ jsonrpc: '2.0', id: req.body.id, result: {} });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 MCP Server live on port ${PORT}`));
