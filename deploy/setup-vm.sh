#!/usr/bin/env bash
# Setup awal VM Ubuntu Oracle Cloud untuk HabitFlow.
# Jalankan sekali sebagai user yang punya sudo:  bash setup-vm.sh
set -euo pipefail

echo "==> Memasang Docker dan Docker Compose"
if ! command -v docker >/dev/null 2>&1; then
    sudo apt-get update
    sudo apt-get install -y docker.io docker-compose-v2
    sudo systemctl enable --now docker
    sudo usermod -aG docker "$USER"
    echo "    Docker terpasang. Kamu perlu logout lalu login lagi agar bisa"
    echo "    menjalankan docker tanpa sudo."
else
    echo "    Docker sudah terpasang, dilewati."
fi

echo "==> Membuka port 80 dan 443 di firewall internal VM"
# Oracle memblokir port ini di dalam instance, terpisah dari Security List
# di console. Keduanya harus dibuka.
open_port() {
    local port="$1"
    if sudo iptables -C INPUT -p tcp --dport "$port" --state NEW -j ACCEPT 2>/dev/null; then
        echo "    Port $port sudah terbuka, dilewati."
        return
    fi
    sudo iptables -I INPUT -p tcp --dport "$port" --state NEW -j ACCEPT
    echo "    Port $port dibuka."
}
open_port 80
open_port 443

if command -v netfilter-persistent >/dev/null 2>&1; then
    sudo netfilter-persistent save
elif command -v nft >/dev/null 2>&1 && ! command -v iptables >/dev/null 2>&1; then
    echo "    Peringatan: image ini memakai nftables tanpa kompatibilitas iptables."
    echo "    Aturan di atas tidak akan tersimpan. Jalankan manual:"
    echo "      sudo nft add rule inet filter INPUT tcp dport { 80, 443 } accept"
else
    sudo sh -c 'iptables-save > /etc/iptables/rules.v4' 2>/dev/null || \
        echo "    Peringatan: aturan belum tersimpan permanen. Tambahkan iptables-persistent."
fi

echo "==> Menambah swap 2GB (mencegah build kehabisan memori)"
if [ "$(sudo swapon --show --noheadings | wc -l)" -eq 0 ] && [ ! -f /swapfile ]; then
    sudo fallocate -l 2G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile >/dev/null
    sudo swapon /swapfile
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
    echo "    Swap 2GB aktif."
else
    echo "    Swap sudah ada, dilewati."
fi

echo
echo "==> Selesai."
echo
echo "Langkah berikutnya:"
echo "  1. Logout lalu login lagi (agar grup docker aktif), lalu: cd deploy"
echo "  2. cp .env.example .env  dan isi semua nilainya"
echo "  3. docker compose up -d --build"
echo
echo "Jangan lupa membuka port 80 dan 443 di Oracle Console:"
echo "  Networking → Virtual Cloud Networks → Security Lists → Ingress Rules"
