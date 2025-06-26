<script lang="ts">
  import { authStore } from "../stores/auth.js";
  import { createEventDispatcher } from "svelte";

  const dispatch = createEventDispatcher();

  let email = "";
  let password = "";
  let showPassword = false;
  let showEmailLogin = false;

  $: loading = $authStore.loading;
  $: authorizing = $authStore.authorizing;
  $: error = $authStore.error;

  const handleMicrosoftLogin = async () => {
    try {
      authStore.clearError();
      await authStore.signInWithMicrosoft();
      dispatch("success");
    } catch (err) {
      console.error("Microsoft login failed:", err);
      // Error is handled by the store
    }
  };

  const handleEmailLogin = async () => {
    if (!email || !password) return;

    try {
      authStore.clearError();
      await authStore.signInWithEmail(email, password);
      dispatch("success");
    } catch (err) {
      console.error("Email login failed:", err);
      // Error is handled by the store
    }
  };

  const togglePasswordVisibility = () => {
    showPassword = !showPassword;
  };

  const clearError = () => {
    authStore.clearError();
  };
</script>

<div class="login-container">
  <div class="login-card">
    <div class="login-header">
      <h1>Product Group Editor</h1>
      <p>Sign in to access the product group management system</p>
    </div>

    {#if error}
      <div class="error-message">
        <div class="error-content">
          <span class="error-icon">⚠️</span>
          <span class="error-text">{error}</span>
          <button
            class="error-close"
            on:click={clearError}
            aria-label="Clear error"
          >
            ×
          </button>
        </div>
      </div>
    {/if}

    <div class="login-form">
      <!-- Microsoft OAuth Login (Primary) -->
      <button
        class="microsoft-button"
        on:click={handleMicrosoftLogin}
        disabled={authorizing || loading}
        type="button"
      >
        {#if authorizing}
          <div class="spinner"></div>
          <span>Signing in...</span>
        {:else}
          <svg class="microsoft-icon" viewBox="0 0 21 21" aria-hidden="true">
            <rect x="1" y="1" width="9" height="9" fill="#f25022" />
            <rect x="12" y="1" width="9" height="9" fill="#00a4ef" />
            <rect x="1" y="12" width="9" height="9" fill="#ffb900" />
            <rect x="12" y="12" width="9" height="9" fill="#7fba00" />
          </svg>
          <span>Sign in with Microsoft</span>
        {/if}
      </button>

      <!-- Divider -->
      <div class="divider">
        <span>or</span>
      </div>

      <!-- Toggle Email Login -->
      {#if !showEmailLogin}
        <button
          class="email-toggle-button"
          on:click={() => (showEmailLogin = true)}
          type="button"
        >
          Sign in with Email
        </button>
      {:else}
        <!-- Email/Password Form -->
        <form on:submit|preventDefault={handleEmailLogin} class="email-form">
          <div class="form-group">
            <label for="email">Email</label>
            <input
              id="email"
              type="email"
              bind:value={email}
              placeholder="your.name@cover.build"
              required
              disabled={loading}
              autocomplete="email"
            />
          </div>

          <div class="form-group">
            <label for="password">Password</label>
            <div class="password-input">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                bind:value={password}
                placeholder="Enter your password"
                required
                disabled={loading}
                autocomplete="current-password"
              />
              <button
                type="button"
                class="password-toggle"
                on:click={togglePasswordVisibility}
                aria-label={showPassword ? "Hide password" : "Show password"}
                disabled={loading}
              >
                {showPassword ? "👁️" : "👁️‍🗨️"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            class="email-submit-button"
            disabled={loading || !email || !password}
          >
            {#if loading}
              <div class="spinner"></div>
              <span>Signing in...</span>
            {:else}
              Sign in with Email
            {/if}
          </button>

          <button
            type="button"
            class="back-button"
            on:click={() => (showEmailLogin = false)}
          >
            Back to Microsoft Sign-in
          </button>
        </form>
      {/if}
    </div>

    <div class="login-footer">
      <p>Access restricted to @cover.build and @buildcover.com domains</p>
    </div>
  </div>
</div>

<style>
  .login-container {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    padding: 1rem;
  }

  .login-card {
    background: white;
    border-radius: 12px;
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.1);
    width: 100%;
    max-width: 400px;
    padding: 2rem;
  }

  .login-header {
    text-align: center;
    margin-bottom: 2rem;
  }

  .login-header h1 {
    margin: 0 0 0.5rem 0;
    font-size: 1.75rem;
    font-weight: 600;
    color: #1f2937;
  }

  .login-header p {
    margin: 0;
    color: #6b7280;
    font-size: 0.875rem;
    line-height: 1.4;
  }

  .error-message {
    margin-bottom: 1.5rem;
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 8px;
    padding: 0.75rem;
  }

  .error-content {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .error-icon {
    flex-shrink: 0;
    font-size: 1rem;
  }

  .error-text {
    flex: 1;
    color: #dc2626;
    font-size: 0.875rem;
    line-height: 1.4;
  }

  .error-close {
    flex-shrink: 0;
    background: none;
    border: none;
    color: #dc2626;
    cursor: pointer;
    font-size: 1.25rem;
    padding: 0;
    line-height: 1;
  }

  .error-close:hover {
    color: #991b1b;
  }

  .login-form {
    margin-bottom: 2rem;
  }

  .microsoft-button {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    background: #2f2f2f;
    color: white;
    border: none;
    border-radius: 8px;
    padding: 0.875rem 1rem;
    font-size: 0.925rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .microsoft-button:hover:not(:disabled) {
    background: #1f1f1f;
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }

  .microsoft-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .microsoft-icon {
    width: 18px;
    height: 18px;
  }

  .divider {
    display: flex;
    align-items: center;
    margin: 1.5rem 0;
    color: #6b7280;
    font-size: 0.875rem;
  }

  .divider::before,
  .divider::after {
    content: "";
    flex: 1;
    height: 1px;
    background: #e5e7eb;
  }

  .divider span {
    padding: 0 1rem;
  }

  .email-toggle-button {
    width: 100%;
    background: transparent;
    color: #4f46e5;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    padding: 0.875rem 1rem;
    font-size: 0.925rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .email-toggle-button:hover {
    border-color: #4f46e5;
    background: #f8fafc;
  }

  .email-form {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .form-group label {
    font-size: 0.875rem;
    font-weight: 500;
    color: #374151;
  }

  .form-group input {
    padding: 0.75rem;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    font-size: 0.925rem;
    transition: border-color 0.2s ease;
  }

  .form-group input:focus {
    outline: none;
    border-color: #4f46e5;
    box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1);
  }

  .form-group input:disabled {
    background: #f9fafb;
    opacity: 0.6;
  }

  .password-input {
    position: relative;
  }

  .password-toggle {
    position: absolute;
    right: 0.75rem;
    top: 50%;
    transform: translateY(-50%);
    background: none;
    border: none;
    cursor: pointer;
    font-size: 1rem;
    padding: 0.25rem;
    border-radius: 4px;
    transition: background-color 0.2s ease;
  }

  .password-toggle:hover:not(:disabled) {
    background: #f3f4f6;
  }

  .password-toggle:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .email-submit-button {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    background: #4f46e5;
    color: white;
    border: none;
    border-radius: 8px;
    padding: 0.875rem 1rem;
    font-size: 0.925rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
    margin-top: 0.5rem;
  }

  .email-submit-button:hover:not(:disabled) {
    background: #4338ca;
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
  }

  .email-submit-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .back-button {
    width: 100%;
    background: transparent;
    color: #6b7280;
    border: none;
    padding: 0.75rem;
    font-size: 0.875rem;
    cursor: pointer;
    transition: color 0.2s ease;
  }

  .back-button:hover {
    color: #374151;
  }

  .spinner {
    width: 16px;
    height: 16px;
    border: 2px solid transparent;
    border-top: 2px solid currentColor;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .login-footer {
    text-align: center;
    padding-top: 1.5rem;
    border-top: 1px solid #e5e7eb;
  }

  .login-footer p {
    margin: 0;
    color: #6b7280;
    font-size: 0.8rem;
  }
</style>
