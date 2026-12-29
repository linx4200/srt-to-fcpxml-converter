/* 浏览器可能禁止访问 localStorage，偏好不可用时仍允许在当前会话操作。 */
export function readPreference(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function savePreference(key: string, preference: string) {
  try {
    window.localStorage.setItem(key, preference);
  } catch {
    // 存储被禁用或空间不足时，继续使用内存中的选择。
  }
}
