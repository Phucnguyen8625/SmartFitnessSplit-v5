// Expo's newer global fetch rejects React Native's { uri, name, type } form
// parts. Native XMLHttpRequest supports them on iOS and Android without
// loading the full image/video into JavaScript memory or changing global fetch.
export function uploadMultipart(url, token, form, timeout = 180000) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.timeout = timeout;
    xhr.setRequestHeader("Authorization", "Bearer " + token);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.onload = () => {
      if (xhr.status === 0) {
        reject(Error("Không kết nối được máy chủ cộng đồng."));
        return;
      }
      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        json: async () => JSON.parse(xhr.responseText),
      });
    };
    xhr.onerror = () => reject(Error("Không kết nối được máy chủ cộng đồng."));
    xhr.ontimeout = xhr.onabort = () => reject(Error("Aborted"));
    // Let the native networking stack add Content-Type and multipart boundary.
    xhr.send(form);
  });
}
