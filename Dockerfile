# The server example in a container. Build: docker build -t cetakan-server .
# Run: docker compose up, or docker run --rm -p 8080:8080 cetakan-server
# There is nothing to install: the server uses node's own http module, so the image is the
# runtime plus two files. Free to build and run on your own machine.
FROM node:22-alpine

WORKDIR /app
ENV PORT=8080
ENV NODE_ENV=production

COPY server/ ./server/

# Not root, so a bug in the server cannot write to the image.
USER node

EXPOSE 8080

# The image answers the same question the workflow asks it.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/main.js"]
