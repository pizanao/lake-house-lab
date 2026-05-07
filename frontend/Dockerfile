FROM node:25.8.0


WORKDIR /app

COPY package.json .

RUN npm install -g vite && npm install

COPY . .

EXPOSE 5103

CMD ["npm", "run", "dev"]
