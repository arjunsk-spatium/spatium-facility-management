import { computed } from 'vue'
import { useAuthStore } from '../stores/auth'

/** May the signed-in user assign permissions? The submodule is "Management Staff", or "User Management" where it is not split. */
export const useManageAccess = () => {
    const authStore = useAuthStore()
    const canManageAccess = computed(() =>
        authStore.hasPermission('users-management:manage_access') || authStore.hasPermission('user_management:manage_access'))
    return { canManageAccess }
}
