<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import { page } from "$app/stores";
  import {
    authStore,
    userInfo,
    isAuthenticated,
    isSoftwareEng,
  } from "../lib/stores/auth.js";
  import LoginForm from "../lib/components/LoginForm.svelte";
  import Logo from "$lib/components/logo/Logo.svelte";
  import { Toaster } from "svelte-sonner";
  import { goto } from "$app/navigation";
  import CommandBox from "$lib/components/pgd/CommandBox.svelte";
  import ServiceEnvOverrides from "$lib/components/ServiceEnvOverrides.svelte";

  export let data;

  // Initialize auth store when component mounts
  onMount(() => {
    authStore.init();
  });

  $: initialized = $authStore.initialized;
  $: authenticated = $isAuthenticated;
  $: currentUserInfo = $userInfo;

  const handleSignOut = async () => {
    try {
      await authStore.signOut();
    } catch (error) {
      console.error("Sign out error:", error);
    }
  };

  const handleLoginSuccess = () => {
    // Login successful, user will be automatically redirected to main content
    goto("/template-projects");
  };
</script>

<svelte:head>
  <title>autogen</title>
  <meta name="description" content="Manage product groups and configurations" />
</svelte:head>

{#if !initialized}
  <!-- Loading state while auth is initializing -->
  <div
    class="min-h-screen flex flex-col items-center justify-center gap-4 text-gray-500"
  >
    <div
      class="h-10 w-10 border-4 border-gray-300 border-t-blue-500 rounded-full animate-spin"
    ></div>
    <p>Initializing application...</p>
  </div>
{:else if !authenticated}
  <!-- Show login form if not authenticated -->
  <LoginForm on:success={handleLoginSuccess} />
{:else if currentUserInfo && !currentUserInfo.isAllowedDomain}
  <!-- Show error if user doesn't have allowed domain -->
  <div
    class="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-red-200 to-red-300"
  >
    <div class="bg-white p-8 rounded-xl shadow-lg text-center max-w-md">
      <h1 class="text-2xl font-bold mb-4">Access Denied</h1>
      <p>
        Your email domain ({currentUserInfo.domain}) is not authorized to access
        this application.
      </p>
      <p>
        Please use an email address from @cover.build or @buildcover.com domain.
      </p>
      <button class="sign-out-button" on:click={handleSignOut}>
        Sign out and try again
      </button>
    </div>
  </div>
{:else if currentUserInfo && !currentUserInfo.isSoftwareEng && !currentUserInfo.isTechnician}
  <!-- Show error if user doesn't have proper role -->
  <div
    class="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-red-200 to-red-300"
  >
    <div class="bg-white p-8 rounded-xl shadow-lg text-center max-w-md">
      <h1 class="text-2xl font-bold mb-4">Access Denied</h1>
      <p>
        Your account ({currentUserInfo.username}) does not have the required
        permissions to access this application.
      </p>
      <p>Please contact your administrator for access.</p>
      <button class="sign-out-button" on:click={handleSignOut}>Sign out</button>
    </div>
  </div>
{:else}
  <!-- Main application layout for authenticated users -->
  <div class="min-h-screen flex flex-col">
    <!-- Navigation Header (hidden on viewer, playground, and pipe pages) -->
    {#if !$page.url.pathname.startsWith("/viewer") && !$page.url.pathname.startsWith("/playground") && !$page.url.pathname.startsWith("/pipe")}
      <header
        class="bg-white sticky top-0 z-10 opacity-80 border-b border-gray-200"
      >
        <div class="flex items-center justify-between h-16 px-4 w-full">
          <div class="flex items-center space-x-8">
            <h1 class="text-xl font-semibold">
              <a href="/template-projects" class="flex items-center">
                <Logo size={32} />
              </a>
            </h1>
            <nav class="flex items-center space-x-4">
              <a
                href="/template-projects"
                class="px-3 py-2 text-sm font-medium rounded-md transition-colors {$page
                  .url.pathname === '/template-projects'
                  ? 'bg-blue-100 text-blue-700'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'}"
              >
                Projects
              </a>
              <a
                href="/catalog"
                class="px-3 py-2 text-sm font-medium rounded-md transition-colors {$page
                  .url.pathname === '/catalog'
                  ? 'bg-blue-100 text-blue-700'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'}"
              >
                Catalog
              </a>
              <a
                href="/config-viewer"
                class="px-3 py-2 text-sm font-medium rounded-md transition-colors {$page
                  .url.pathname === '/config-viewer'
                  ? 'bg-blue-100 text-blue-700'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'}"
              >
                Config Viewer
              </a>
            </nav>
          </div>
          <div class="flex items-center space-x-4">
            <CommandBox />
            <!-- <ServiceEnvOverrides /> -->
          </div>
        </div>
      </header>
    {/if}

    <!-- Main content area -->
    <main
      class="flex-1 overflow-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100"
    >
      <Toaster />
      <slot />
    </main>
  </div>
{/if}
