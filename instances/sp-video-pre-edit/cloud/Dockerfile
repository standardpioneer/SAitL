# The video work a Worker cannot do. Built from the instance folder; run `pnpm build` in app/ first.
# Debian trixie, as the render needs ffmpeg 7 or later.
FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /job
RUN echo '{"type":"module"}' > package.json
COPY render/video.mjs render/speech.mjs render/look.mjs render/steps.mjs render/
COPY app/packages/ui-lit/dist/marks.js app/packages/ui-lit/dist/
COPY cloud/server.mjs cloud/make.mjs cloud/
EXPOSE 8080
CMD ["node", "cloud/server.mjs"]
