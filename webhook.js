const axios = require('axios');
const cron = require('node-cron');
require('dotenv').config();

const WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;
const UPDATE_INTERVAL = parseInt(process.env.UPDATE_INTERVAL) || 300;

if (!WEBHOOK_URL) {
    console.error('[ERR] DISCORD_WEBHOOK_URL chưa set trong .env');
    process.exit(1);
}

// Mock data - simulate real server status
const MOCK_DATA = {
    'Singapore': {
        emoji: '🇸🇬',
        trials: 18,
        uptime: 99.5,
        ping: 120,
        status: 'healthy'
    },
    'Hong Kong': {
        emoji: '🇭🇰',
        trials: 12,
        uptime: 98.2,
        ping: 145,
        status: 'healthy'
    },
    'Japan': {
        emoji: '🇯🇵',
        trials: 25,
        uptime: 100,
        ping: 95,
        status: 'healthy'
    },
    'America': {
        emoji: '🇺🇸',
        trials: 5,
        uptime: 97.1,
        ping: 200,
        status: 'healthy'
    },
    'Germany': {
        emoji: '🇩🇪',
        trials: 0,
        uptime: 95.8,
        ping: 180,
        status: 'degraded'
    }
};

let serverStatus = {};

console.log('[START] UGPhone Webhook (Mock Data)');
console.log(`[CONFIG] Update interval: ${UPDATE_INTERVAL}s`);
console.log(`[CONFIG] Webhook: ${WEBHOOK_URL.split('/').slice(0, 5).join('/')}/...`);
console.log('[MODE] Using mock data (no API token needed)\n');

// Chạy ngay
checkAndPost();

// Schedule theo cron
const minutes = Math.ceil(UPDATE_INTERVAL / 60);
const cronExpr = `*/${minutes} * * * *`;
cron.schedule(cronExpr, () => {
    checkAndPost();
});

async function checkAndPost() {
    const timestamp = new Date().toLocaleString('vi-VN');
    console.log(`[${timestamp}] Checking servers (mock data)...`);
    
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Load mock data
    Object.entries(MOCK_DATA).forEach(([name, data]) => {
        const isShock = data.trials > 0 && data.status === 'healthy';
        
        serverStatus[name] = {
            shock: isShock,
            trials: data.trials,
            uptime: data.uptime,
            ping: data.ping,
            emoji: data.emoji,
            error: null
        };
        
        console.log(`  ${isShock ? '🟢' : '🔴'} ${name}: ${data.trials} trials available`);
    });
    
    // Post result
    await sendWebhook();
}

async function sendWebhook() {
    try {
        // Tách shock vs no shock
        const shock = Object.entries(serverStatus)
            .filter(([_, s]) => s.shock)
            .map(([name, s]) => `${s.emoji} **${name}**`);
        
        const noShock = Object.entries(serverStatus)
            .filter(([_, s]) => !s.shock)
            .map(([name, s]) => `${s.emoji} **${name}**`);
        
        // Chi tiết mỗi server
        const details = Object.entries(serverStatus)
            .map(([name, s]) => {
                const indicator = s.shock ? '🟢' : '🔴';
                return `${indicator} **${name}** | ${s.trials} trials | ${s.uptime}% uptime | ${s.ping}ms`;
            })
            .join('\n');
        
        // Server tốt nhất
        const best = Object.entries(serverStatus)
            .filter(([_, s]) => s.shock)
            .sort((a, b) => a[1].ping - b[1].ping)[0];
        
        // Build embed
        const embed = {
            title: '📡 UGPhone Trial Server Status',
            color: shock.length > 0 ? 65280 : 16750899,
            fields: [
                {
                    name: '🟢 SHOCK AVAILABLE',
                    value: shock.length > 0 ? shock.join('\n') : '❌ No servers with shock',
                    inline: true
                },
                {
                    name: '🔴 NO SHOCK',
                    value: noShock.length > 0 ? noShock.join('\n') : '✅ All servers in shock!',
                    inline: true
                },
                {
                    name: '📊 Detailed Server Info',
                    value: `\`\`\`\n${details}\n\`\`\``,
                    inline: false
                },
                {
                    name: '⚡ Best Server',
                    value: best 
                        ? `${best[0]} ${best[1].emoji} - Fastest response + shock available`
                        : '❌ No servers available for shock',
                    inline: false
                }
            ],
            footer: { 
                text: `🔄 Auto-update: every ${UPDATE_INTERVAL}s | Mock Data Mode` 
            },
            timestamp: new Date().toISOString()
        };
        
        // Post to webhook
        const response = await axios.post(WEBHOOK_URL, {
            username: 'UGPhone Shock Bot',
            avatar_url: 'https://cdn-icons-png.flaticon.com/512/1995/1995487.png',
            embeds: [embed]
        });
        
        console.log('[OK] Posted to Discord webhook\n');
        
    } catch (error) {
        console.error('[ERR] Webhook post failed:', error.message);
        if (error.response) {
            console.error('[ERR] Response:', error.response.status, error.response.data);
        }
        console.log();
    }
}

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n[STOP] Webhook stopped');
    process.exit(0);
});