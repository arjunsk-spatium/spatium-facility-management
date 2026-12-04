export interface ModuleChild {
    key: string
    label: string
    route: string
    /** The backend submodule name, when the menu shows a different label. */
    apiName?: string
}

export interface Module {
    key: string
    label: string
    icon?: string
    route?: string
    children?: ModuleChild[]
}

// Static definition of all available modules in the system
const registry: Module[] = [
    { key: 'dashboard', label: 'Dashboard', icon: 'BarChartOutlined', route: '/dashboard' },
    {
        key: 'visitors',
        label: 'Visitors',
        icon: 'UsergroupAddOutlined',
        children: [
            { key: 'visitors-insights', label: 'Insights', route: '/visitors/insights' },
            { key: 'visitors-list', label: 'All Visitors', route: '/visitors' }
        ]
    },
    {
        key: 'companies',
        label: 'Companies',
        icon: 'BankOutlined',
        children: [
            { key: 'companies-insights', label: 'Insights', route: '/companies/insights' },
            { key: 'companies-list', label: 'All Companies', route: '/companies' }
        ]
    },
    {
        key: 'helpdesk',
        label: 'Helpdesk',
        icon: 'CustomerServiceOutlined',
        children: [
            { key: 'helpdesk-insights', label: 'Insights', route: '/helpdesk/insights' },
            { key: 'helpdesk-tickets', label: 'Tickets', route: '/helpdesk' },
            { key: 'helpdesk-roles', label: 'Helpdesk Roles', route: '/helpdesk/roles' }
        ]
    },
    {
        key: 'facilities',
        label: 'Facilities',
        icon: 'HomeOutlined',
        children: [
            { key: 'facilities-insights', label: 'Insights', route: '/facilities/insights' },
            { key: 'facilities-list', label: 'All Facilities', route: '/facilities' }
        ]
    },
    {
        key: 'meeting_rooms',
        label: 'Meeting Rooms',
        icon: 'CalendarOutlined',
        children: [
            { key: 'meeting-rooms-insights', label: 'Insights', route: '/meeting-rooms/insights' },
            { key: 'meeting-rooms-list', label: 'All Rooms', route: '/meeting-rooms' },
            { key: 'meeting-rooms-bookings', label: 'Bookings', route: '/meeting-rooms/bookings' }
        ]
    },
    {
        key: 'invoices',
        label: 'Invoices',
        icon: 'FileTextOutlined',
        children: [
            { key: 'invoices-list', label: 'All Invoices', route: '/invoices' },
            { key: 'invoices-recurring', label: 'Recurring Templates', apiName: 'Recurring Invoice', route: '/invoices/recurring' },
            { key: 'invoices-termsheets', label: 'Termsheet', route: '/invoices/termsheets' },
            { key: 'invoices-tax-settings', label: 'Tax Settings', route: '/invoices/tax-settings' },
        ]
    },
    {
        key: 'users',
        label: 'User Management',
        icon: 'TeamOutlined',
        children: [
            { key: 'users-management', label: 'Management Staff', route: '/users/management' },
            { key: 'users-operational', label: 'Operational Staff', route: '/users/operational' }
        ]
    },
    { key: 'banners', label: 'Banners', icon: 'PictureOutlined', route: '/banners' },
    {
        key: 'feed',
        label: 'Feed',
        icon: 'NotificationOutlined',
        children: [
            { key: 'feed-list', label: 'Feed', route: '/feed' }
        ]
    },
    { key: 'configure', label: 'Configure', icon: 'SettingOutlined', route: '/configure' },
    {
        key: 'frontdesk',
        label: 'Front Desk',
        icon: 'SafetyCertificateOutlined',
        children: [
            { key: 'frontdesk-visitors', label: 'All Visitors', route: '/frontdesk/visitors' }
        ]
    },
    // SPOC Modules - for company SPOCs
    { key: 'spoc_dashboard', label: 'Company Dashboard', icon: 'DashboardOutlined', route: '/spoc' },
    {
        key: 'spoc_visitors',
        label: 'Visitors',
        icon: 'UsergroupAddOutlined',
        children: [
            { key: 'spoc-visitors-insights', label: 'Insights', route: '/spoc/visitors/insights' },
            { key: 'spoc-visitors-list', label: 'Visitor List', route: '/spoc/visitors' },
            { key: 'spoc-visitors-invite', label: 'Invite Visitor', route: '/spoc/visitors/invite' }
        ]
    },
    { key: 'spoc_employees', label: 'Employees', icon: 'TeamOutlined', route: '/spoc/employees' },
    { key: 'spoc_bookings', label: 'Bookings', icon: 'CalendarOutlined', route: '/spoc/bookings' },
    { key: 'spoc_config', label: 'Configuration', icon: 'SettingOutlined', route: '/spoc/config' }
]

/** The label the app shows for a backend submodule name (e.g. "Recurring Invoice" → "Recurring Templates"). */
export const submoduleLabel = (name: string): string =>
    registry.flatMap(m => m.children ?? []).find(c => c.apiName === name)?.label ?? name

export const useModuleRegistry = () => {
    const getAllModules = (): Module[] => {
        return registry
    }

    return {
        getAllModules
    }
}
