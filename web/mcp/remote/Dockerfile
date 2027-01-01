# The remote server. Build it from mcp/dist after `npm run mcp:build && npm run mcp:package`:
#   docker build -f mcp/remote/Dockerfile -t stabileo-mcp-remote mcp/dist
FROM node:24-slim
ENV NODE_ENV=production STABILEO_MCP_HOST=0.0.0.0 STABILEO_MCP_PORT=8931 STABILEO_MCP_ROOT=/data
COPY package /app
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8931
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.STABILEO_MCP_PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "/app/remote.mjs"]
