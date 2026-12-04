import { apiClient } from "./apiClient";

export const recommendationApi = {
  async list(): Promise<string[]> {
    const res = await apiClient.get<string[]>("recommendations/index.php");
    return res.success && res.data ? res.data : [];
  },
};
