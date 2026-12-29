FROM node:22-slim

WORKDIR /app

# Install runtime dependencies for ONNX (OpenMP support)
RUN apt-get update && apt-get install -y libgomp1 && rm -rf /var/lib/apt/lists/*

# Copy package files and install production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy the rest of the application code
COPY --chown=node:node . .

RUN mkdir -p /app/models-cache && chown node:node /app/models-cache
ENV MODEL_CACHE=/app/models-cache
USER node

# Set default port
ENV PORT=8000
EXPOSE 8000

# Start the application
CMD ["node", "server.js"]
