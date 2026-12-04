import { canOpenInvoiceRoute } from '../../composables/useInvoicePermissions'

export default defineNuxtRouteMiddleware(async (to, from) => {
    // Skip if on server side or if not authenticated (auth middleware handles that)
    // We assume auth middleware runs before this or we check auth state here
    const authStore = useAuthStore();
    
    // Modules map path to module key
    // Note: /configure is not listed here because it's accessible to all authenticated users
    const moduleMap: Record<string, string> = {
        '/companies': 'companies',
        '/visitors': 'visitors',
        '/helpdesk/roles': 'helpdesk-roles',
        '/helpdesk': 'helpdesk',
        '/facilities': 'facilities',
        '/users/management': 'users-management',
        '/users/operational': 'users-operational',
        '/users': 'users',
        '/meeting-rooms': 'meeting_rooms',
        '/invoices': 'invoices',
        '/banners': 'banners',
        '/feed': 'feed-list',
        '/configure': 'configure',
        '/frontdesk': 'frontdesk',
        '/spoc/bookings': 'spoc_bookings',
        '/spoc/visitors': 'spoc_visitors',
        '/spoc/employees': 'spoc_employees',
        '/spoc/config': 'spoc_config',
        '/spoc': 'spoc_dashboard'
    };

    const restrictedModuleKey = Object.keys(moduleMap).find(path => to.path.startsWith(path));

    // Logged out: modules are empty, so checking them would lose the original path.
    // Redirect here rather than only skipping, because not every restricted page uses the `auth` middleware.
    const loginRedirect = () => restrictedModuleKey
        ? navigateTo({ path: '/login', query: { redirect: to.fullPath } })
        : undefined;

    if (!authStore.isAuthenticated) return loginRedirect();

    // Ensure modules are loaded
    if (authStore.modules.length === 0 && authStore.isAuthenticated) {
        await authStore.fetchModules();
        // An expired session logs the user out while fetching
        if (!authStore.isAuthenticated) return loginRedirect();
    }

    // If SPOC accesses /dashboard, redirect to /spoc
    if (to.path === '/dashboard' || to.path === '/dashboard/') {
        if (authStore.isSpoc || (authStore.hasModule('spoc_dashboard') && !authStore.hasModule('dashboard'))) {
            return navigateTo('/spoc');
        }
    }

    if (restrictedModuleKey) {
        const requiredModule = moduleMap[restrictedModuleKey];

        const allowed = !requiredModule || (authStore.hasModule(requiredModule)
            && (requiredModule !== 'invoices' || canOpenInvoiceRoute(to.path, authStore.permissions)));
        if (!allowed) {
            // Redirect to spoc for SPOC users, or dashboard for regular users
            if (authStore.isSpoc || authStore.hasModule('spoc_dashboard')) {
                return navigateTo('/spoc');
            }
            return navigateTo('/dashboard');
        }
    }
});
