FROM node:18-slim

WORKDIR /app

# Install runtime dependencies for ONNX (OpenMP support)
RUN apt-get update && apt-get install -y libgomp1 && rm -rf /var/lib/apt/lists/*

# Copy package.json and install dependencies
COPY package*.json ./
RUN npm install

# Copy the rest of the application code
COPY . .

# Set default port
ENV PORT=8000
EXPOSE 8000

# Start the application
CMD ["npm", "start"]
