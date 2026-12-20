FROM node:22-slim

WORKDIR /app

# Install runtime dependencies for ONNX (OpenMP support)
RUN apt-get update && apt-get install -y libgomp1 && rm -rf /var/lib/apt/lists/*

# Copy package files and install production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy the rest of the application code
COPY --chown=node:node . .

USER node

# Set default port
ENV PORT=8000
EXPOSE 8000

# Start the application
CMD ["npm", "start"]
