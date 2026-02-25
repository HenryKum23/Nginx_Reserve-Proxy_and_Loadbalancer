# Nginx Reverse Proxy & Load Balancer

A practical guide covering the implementation of Nginx as a **Reverse Proxy** and **Load Balancer** on a local machine using a Node.js application.

---

## Table of Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Part 1 — Nginx Reverse Proxy](#part-1--nginx-reverse-proxy)
- [Part 2 — Nginx Load Balancer](#part-2--nginx-load-balancer)
- [Nginx Configuration Reference](#nginx-configuration-reference)
- [Testing](#testing)
- [Key Concepts](#key-concepts)
- [Author](#Henry)

---

## Overview

This project demonstrates two core Nginx capabilities:

| Feature | Description |
|---|---|
| **Reverse Proxy** | Nginx sits in front of a Node.js app, forwarding client requests to the backend |
| **Load Balancer** | Nginx distributes incoming traffic across multiple Node.js instances using Round Robin |

**Traffic Flow:**

```
# Reverse Proxy
Client → Nginx (port 8080) → Node.js App (port 3000)

# Load Balancer
Client → Nginx (port 8080) → Node.js App (port 3000)
                            → Node.js App (port 3001)
                            → Node.js App (port 3002)
```

---

## Prerequisites

Ensure the following are installed on your machine:

- [Nginx](https://nginx.org/) — `brew install nginx` (macOS)
- [Node.js](https://nodejs.org/) — `brew install node`
- [npm](https://www.npmjs.com/) — comes with Node.js

Verify installations:

```bash
nginx -v
node --version
npm --version
```

---

## Project Structure

```
project/
├── public/
│   ├── index.html        # Main HTML page
│   ├── css/              # Stylesheets
│   ├── js/               # JavaScript files
│   └── images/           # Image assets
├── server.js             # Node.js Express server
├── package.json          # Node.js dependencies
└── Dockerfile            # Docker configuration
```

---

## Part 1 — Nginx Reverse Proxy

### What is a Reverse Proxy?

A reverse proxy sits between the client and your backend server. Instead of clients accessing your Node.js app directly, all requests go through Nginx first.

```
Without Reverse Proxy:    Client → Node.js (port 3000)  ← exposed
With Reverse Proxy:       Client → Nginx (port 8080) → Node.js (port 3000) ← hidden
```

**Benefits:**
- Hides backend server from public access
- Single entry point for all traffic
- Enables SSL termination, caching, and compression
- Adds a security layer between clients and your application

### Step 1 — Start the Node.js Server

```bash
cd your-project-folder
npm install
node server.js
```

Verify it's running:
```
http://localhost:3000
```

### Step 2 — Configure Nginx

Edit your Nginx configuration file:

```bash
nano /usr/local/etc/nginx/nginx.conf
```

Update the `location` block inside the `server` block:

```nginx
server {
    listen       8080;
    server_name  localhost;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### Step 3 — Test and Restart Nginx

```bash
# Test configuration for syntax errors
nginx -t

# Restart Nginx
brew services restart nginx
```

### Step 4 — Access via Nginx

```
http://localhost:8080
```

Nginx now forwards all requests to your Node.js app. The client only ever sees port `8080` — port `3000` is completely hidden.

---

## Part 2 — Nginx Load Balancer

### What is a Load Balancer?

A load balancer distributes incoming traffic across multiple backend servers. Every load balancer is built on top of a reverse proxy — Nginx first acts as a proxy, then decides **which** server to forward each request to.

```
Client → Nginx (port 8080) → Server 1 (port 3000)  ← Round Robin
                            → Server 2 (port 3001)
                            → Server 3 (port 3002)
```

**Benefits:**
- Prevents any single server from being overwhelmed
- High availability — if one server goes down, others continue serving traffic
- Scalability — add more servers to the upstream pool as demand grows
- Zero-downtime deployments — update servers one at a time

### Step 1 — Run Multiple Server Instances

Open **three separate terminal tabs** and run:

```bash
# Terminal 1
PORT=3000 node server.js

# Terminal 2
PORT=3001 node server.js

# Terminal 3
PORT=3002 node server.js
```

All three instances should now be running:

```
Server running on port 3000
Server running on port 3001
Server running on port 3002
```

### Step 2 — Add Request Logging to server.js

To observe which server handles each request, add this middleware to `server.js`:

```javascript
app.use((req, res, next) => {
  console.log(`Request served by server on PORT ${process.env.PORT || 3000}`);
  next();
});
```

### Step 3 — Configure Nginx for Load Balancing

Edit your Nginx configuration:

```bash
nano /usr/local/etc/nginx/nginx.conf
```

Add the `upstream` block **inside** the `http` block but **above** the `server` block, and update `proxy_pass` to reference it:

```nginx
http {

    # Define upstream servers (load balancer pool)
    upstream myapp {
        server localhost:3000;
        server localhost:3001;
        server localhost:3002;
    }

    server {
        listen       8080;
        server_name  localhost;

        # Disable keepalive for visible round-robin testing
        keepalive_timeout 0;

        location / {
            proxy_pass http://myapp;   # references upstream block
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
        }
    }
}
```

### Step 4 — Test and Restart Nginx

```bash
nginx -t
brew services restart nginx
```

### Step 5 — Verify Load Balancing

Use `curl` to send multiple requests and observe Round Robin in action:

```bash
for i in {1..6}; do curl -s http://localhost:8080 > /dev/null && echo "Request $i sent"; done
```

Watch your three terminal tabs — you should see output rotating between servers:

```
Terminal 1 → Request served by server on PORT 3000
Terminal 2 → Request served by server on PORT 3001
Terminal 3 → Request served by server on PORT 3002
Terminal 1 → Request served by server on PORT 3000  ← starts again
```

---

## Nginx Configuration Reference

### Full nginx.conf (Load Balancer Setup)

```nginx
worker_processes  1;

events {
    worker_connections  1024;
}

http {
    include       mime.types;
    default_type  application/octet-stream;
    sendfile        on;
    keepalive_timeout  0;

    upstream myapp {
        server localhost:3000;
        server localhost:3001;
        server localhost:3002;
    }

    server {
        listen       8080;
        server_name  localhost;

        location / {
            proxy_pass http://myapp;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        }

        error_page   500 502 503 504  /50x.html;
        location = /50x.html {
            root   html;
        }
    }
}
```

### Load Balancing Algorithms

Nginx supports multiple algorithms beyond the default Round Robin:

```nginx
upstream myapp {
    # Round Robin (default) — rotates evenly
    server localhost:3000;
    server localhost:3001;

    # Least Connections — sends to server with fewest active connections
    # least_conn;

    # IP Hash — same client always goes to same server
    # ip_hash;

    # Weighted — server 3000 gets twice the traffic
    # server localhost:3000 weight=2;
    # server localhost:3001 weight=1;
}
```

---

## Testing

| Method | Command |
|---|---|
| Single request | `curl http://localhost:8080` |
| Multiple requests (loop) | `for i in {1..9}; do curl -s http://localhost:8080 > /dev/null && echo "Request $i"; done` |
| Check Nginx status | `brew services info nginx` |
| Check Nginx config | `nginx -t` |
| View Nginx error logs | `tail -f /usr/local/var/log/nginx/error.log` |

---

## Key Concepts

| Concept | Summary |
|---|---|
| **Reverse Proxy** | Forwards client requests to a backend server. Hides backend, adds security layer. |
| **Load Balancer** | Distributes traffic across multiple backends. Built on top of reverse proxy. |
| **Upstream Block** | Defines the pool of backend servers Nginx load balances across. |
| **Round Robin** | Default algorithm — each request goes to the next server in order. |
| **proxy_pass** | The directive that tells Nginx where to forward requests. |
| **keepalive_timeout 0** | Closes connections after each request — useful for observing round-robin locally. |

> **Note:** Every load balancer is a reverse proxy — but not every reverse proxy is a load balancer. Load balancing is simply an additional layer on top of proxying that decides *which* backend server to forward each request to.

---

## Author

**Henry Kumah** — DevOps Engineer

- 📧 [henrykum088@gmail.com](mailto:henrykum088@gmail.com)
- 💼 [LinkedIn](https://www.linkedin.com/in/henry-kumah/)
- 🐙 [GitHub](https://github.com/henrykum23)
- 📍 Belgrade, Serbia

---

*Built and tested on macOS using Nginx installed via Homebrew and Node.js v25.*
