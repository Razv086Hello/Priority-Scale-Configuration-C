
FROM gcc:14-bookworm

WORKDIR /app

# Menyalin backend dan frontend
COPY backend/ ./backend/
COPY frontend/ ./frontend/

# Mengompilasi backend C
RUN gcc -D_GNU_SOURCE -std=c11 -O2 -Wall -Wextra \
    -Ibackend \
    backend/main.c backend/mongoose.c \
    -o server

# Membuat file data jika belum tersedia
RUN test -f backend/tasks.json || printf '[]\n' > backend/tasks.json

# Port default Render
ENV PORT=10000

EXPOSE 10000

# Menjalankan server
CMD ["./server"]
