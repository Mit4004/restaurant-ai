const { PassThrough } = require('node:stream');
const http = require('node:http');

/**
 * Dispatch an HTTP request directly into an Express app/router in-process
 * without binding a TCP socket (works inside restricted sandboxes).
 */
function dispatch(app, { method = 'GET', url = '/', headers = {}, body = undefined } = {}) {
    return new Promise((resolve, reject) => {
        const socket = new PassThrough();
        const req = new http.IncomingMessage(socket);
        req.method = method.toUpperCase();
        req.url = url;
        req.headers = {};
        for (const [k, v] of Object.entries(headers)) {
            req.headers[k.toLowerCase()] = v;
        }

        let payload = null;
        if (body !== undefined) {
            payload = typeof body === 'string' ? body : JSON.stringify(body);
            if (!req.headers['content-type']) {
                req.headers['content-type'] = 'application/json';
            }
            req.headers['content-length'] = String(Buffer.byteLength(payload));
        }

        const res = new http.ServerResponse(req);
        const chunks = [];
        res.write = (chunk) => {
            if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            return true;
        };
        res.end = (chunk) => {
            if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            res.finished = true;
            const rawText = Buffer.concat(chunks).toString('utf8');
            let json = null;
            try {
                json = rawText ? JSON.parse(rawText) : null;
            } catch {
                json = null;
            }
            resolve({
                status: res.statusCode,
                headers: res.getHeaders(),
                text: rawText,
                json: async () => json,
            });
            return res;
        };

        res.on('error', reject);
        app(req, res, (err) => {
            if (err) reject(err);
            else if (!res.finished) {
                res.statusCode = 404;
                res.end();
            }
        });

        process.nextTick(() => {
            if (payload !== null) req.push(payload);
            req.push(null);
        });
    });
}

module.exports = { dispatch };
