-- Helper internal dipanggil dari RPC security definer (berjalan sebagai pemilik), tidak perlu terbuka di API.
revoke execute on function public._require_manager() from public, anon, authenticated;
revoke execute on function public._require_staff() from public, anon, authenticated;
