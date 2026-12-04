import { describe, it, expect, beforeEach, vi } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useAuthStore } from "./auth";

// Mock the userService
vi.mock("../composables/userService", () => ({
    useUserService: () => ({
        getUserModules: vi
            .fn()
            .mockResolvedValue({ modules: ["dashboard", "visitors", "companies"], permissions: ["dashboard:view", "visitor_sticker_print"] }),
        getUserAssignedModules: vi
            .fn()
            .mockResolvedValue({
                submodule_permissions: [],
                feature_permissions: [{ feature_permission: "visitor_sticker_print" }]
            }),
    }),
}));

describe("Auth Store", () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    describe("Initial State", () => {
        it("should have null user initially", () => {
            const store = useAuthStore();
            expect(store.user).toBeNull();
        });

        it("should have null token initially", () => {
            const store = useAuthStore();
            expect(store.token).toBeNull();
        });

        it("should have empty modules array initially", () => {
            const store = useAuthStore();
            expect(store.modules).toEqual([]);
        });
    });

    describe("Getters", () => {
        it("isAuthenticated should return false when no token", () => {
            const store = useAuthStore();
            expect(store.isAuthenticated).toBe(false);
        });

        it("isAuthenticated should return true when token exists", () => {
            const store = useAuthStore();
            store.token = "test-token";
            expect(store.isAuthenticated).toBe(true);
        });

        it("hasModule should return true for existing module", () => {
            const store = useAuthStore();
            store.modules = ["dashboard", "visitors"];
            expect(store.hasModule("dashboard")).toBe(true);
        });

        it("hasModule should return false for non-existing module", () => {
            const store = useAuthStore();
            store.modules = ["dashboard"];
            expect(store.hasModule("visitors")).toBe(false);
        });
    });

    describe("Actions", () => {
        it("login should set user and token", async () => {
            const store = useAuthStore();
            const user = { id: 1, name: "John Doe" };
            const token = "auth-token-123";

            // Mock global $fetch
            const fetchMock = vi.fn().mockResolvedValue({
                success: true,
                data: { user, access: token, refresh: "refresh-token" },
            });
            vi.stubGlobal("$fetch", fetchMock);

            // Mock useRuntimeConfig
            const configMock = { public: { apiBaseUrl: "http://localhost" } };
            vi.stubGlobal("useRuntimeConfig", () => configMock);
            // Mock useValidation (called in catch block, but if success we might not need it)
            // But verify calls

            await store.login("test@example.com", "123456", "app-id");

            expect(store.user).toEqual(user);
            expect(store.token).toBe(token);

            vi.unstubAllGlobals();
        });

        it("logout should clear user, token and modules", () => {
            const store = useAuthStore();
            // Set state directly
            store.user = { name: "Test" };
            store.token = "token";
            store.modules = ["dashboard"];

            store.logout();

            expect(store.user).toBeNull();
            expect(store.token).toBeNull();
            expect(store.modules).toEqual([]);
        });

        it("fetchModules should populate modules array and fetch feature permissions", async () => {
            const store = useAuthStore();
            store.user = { id: "1", name: "User" };
            
            const fetchMock = vi.fn().mockImplementation((url) => {
                if (url.includes('/api/portal/modules/user/?user_id=')) {
                    return Promise.resolve({ data: { feature_permissions: [{ feature_permission: "visitor_sticker_print" }] } });
                }
                if (url.includes('/api/platform/modules/features/')) {
                    return Promise.resolve({ data: [{ id: "visitor_sticker_print", key: "visitor_sticker_print" }] });
                }
                return Promise.resolve({ data: [] });
            });
            
            vi.stubGlobal("useNuxtApp", () => ({ $api: fetchMock }));

            await store.fetchModules();

            expect(store.modules).toContain("dashboard");
            expect(store.modules).toContain("visitors");
            expect(store.modules).toContain("companies");
            expect(store.permissions).toContain("visitor_sticker_print");
            
            vi.unstubAllGlobals();
        });

        it("fetchModules should set SPOC modules when user is SPOC", async () => {
            const store = useAuthStore();
            store.user = { id: "1", email: "spoc@test.com", is_spoc: true };

            await store.fetchModules();

            expect(store.modules).toContain("spoc_dashboard");
            expect(store.modules).toContain("spoc_visitors");
            expect(store.modules).toContain("spoc_employees");
            expect(store.modules).toContain("spoc_doors");
            expect(store.modules).toContain("spoc-visitors-insights");
            expect(store.modules).toContain("spoc-visitors-list");
            expect(store.modules).toContain("spoc-visitors-invite");
            expect(store.modules).toContain("spoc_bookings");
            expect(store.permissions).toContain("meeting-rooms-bookings:view");
            expect(store.permissions).toContain("spoc_bookings:view");
        });

        it("companyId getter should correctly return company id from user context", () => {
            const store = useAuthStore();
            expect(store.companyId).toBeNull();

            store.user = { id: "1", company_id: "comp-1" };
            expect(store.companyId).toBe("comp-1");

            store.user = { id: "1", company: { id: "comp-2" } };
            expect(store.companyId).toBe("comp-2");

            store.user = { id: "1", company: "comp-3" };
            expect(store.companyId).toBe("comp-3");
        });

        it("isSpoc should correctly identify SPOC users", () => {
            const store = useAuthStore();
            expect(store.isSpoc).toBe(false);

            store.user = { id: "1", email: "user@test.com", is_spoc: true };
            expect(store.isSpoc).toBe(true);

            store.user = { id: "2", email: "user@test.com", role: "spoc" };
            expect(store.isSpoc).toBe(true);

            store.user = { id: "3", email: "user@test.com", apps: ["client_portal"] };
            expect(store.isSpoc).toBe(true);

            store.user = { id: "4", email: "regular@test.com" };
            expect(store.isSpoc).toBe(false);

            store.modules = ["spoc_dashboard"];
            expect(store.isSpoc).toBe(true);
        });
    });
});
