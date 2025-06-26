Okay, I will break down the Svelte documentation into a composable set of rules and guidance for an AI, presented as Markdown files. Each file will cover a specific Svelte feature, including explanations, code examples, gotchas, and direct guidance for the LLM.

Here are the sets of MD files:

---

**File: `core_concepts/svelte-files-structure.md`**
```markdown
# Svelte File Structures

This document outlines the different file types Svelte works with and their purpose.

## `.svelte` Files

`.svelte` files are the core building blocks of Svelte applications. They define reusable components.

### Structure

A `.svelte` file can contain up to three main sections, all of which are optional:

1.  **`<script>` block:** Contains JavaScript/TypeScript logic for the component instance.
2.  **`<script module>` block:** Contains JavaScript/TypeScript logic that runs once per module, not per instance.
3.  **Markup:** HTML-like structure for the component's template.
4.  **`<style>` block:** Contains CSS styles scoped to the component.

```svelte
<!--- file: MyComponent.svelte --->
<script module lang="ts">
	// Module-level logic (runs once when module is imported)
	// Rarely used, but good for shared constants or setup related to the component type.
	let moduleInitialized = false;
	if (!moduleInitialized) {
		console.log('MyComponent module initialized');
		moduleInitialized = true;
	}

	export function utilityFunction() {
		return "I'm a module export!";
	}
</script>

<script lang="ts">
	// Instance-level logic (runs for each component instance)
	import { onMount } from 'svelte';

	let instanceMessage = $state('Hello from instance!');
	let { initialProp = 'default' } = $props();

	onMount(() => {
		console.log('MyComponent instance mounted with prop:', initialProp);
	});

	function handleClick() {
		instanceMessage = 'Instance clicked!';
	}
</script>

<!-- Markup: Zero or more HTML elements, Svelte components, or Svelte control flow blocks -->
<div class="my-component">
	<p>{instanceMessage}</p>
	<button onclick={handleClick}>Click Me</button>
	<p>Initial Prop: {initialProp}</p>
</div>

<style>
	/* Styles scoped to this component */
	.my-component {
		border: 1px solid blue;
		padding: 1em;
	}
	p {
		color: navy;
	}
</style>
```

### Key Concepts for `.svelte` files:

*   **`<script>` (Instance Script):**
    *   Runs when a component instance is created.
    *   Use runes like `$state`, `$derived`, `$effect`, `$props` here.
    *   Top-level variable declarations (using `$state`) and imports are accessible in the markup.
    *   Can use `lang="ts"` for TypeScript.
*   **`<script module>` (Module Script):**
    *   Runs once when the module first evaluates.
    *   Variables declared here are accessible in the instance script and markup but not vice-versa.
    *   Can `export` bindings (except `default`, which is the component itself).
    *   Useful for logic that should be shared across all instances or that needs to run only once.
    *   Svelte 4 equivalent: `<script context="module">`.
*   **`<style>`:**
    *   CSS is scoped by default, preventing styles from leaking to other components.
    *   Achieved by adding a unique class (e.g., `svelte-xyz`) to elements and selectors.
    *   See `styling/scoped-styles.md` and `styling/global-styles.md` for more.

## `.svelte.js` and `.svelte.ts` Files

These files behave like regular JavaScript or TypeScript modules but with the added capability of using Svelte runes.

### Purpose

*   Creating reusable reactive logic outside of components.
*   Sharing reactive state across different parts of an application.

**Example: `utils/reactive-counter.svelte.ts`**
```typescript
// file: utils/reactive-counter.svelte.ts
export function createCounter(initialValue: number = 0) {
	let count = $state(initialValue);

	function increment() {
		count++;
	}

	function decrement() {
		count--;
	}

	return {
		get count() { return count; }, // Expose current value reactively
		increment,
		decrement
	};
}

// Shared state example
export const sharedPreferences = $state({
	theme: 'light',
	notificationsEnabled: true
});

// Note: You cannot export reassigned state directly.
// export let mutableCount = $state(0); // THIS IS DISALLOWED if mutableCount is reassigned elsewhere.
// Instead, export the object and mutate its properties, or export getter/setter functions.
```

### Key Concepts for `.svelte.js`/`.svelte.ts` files:

*   **Runes:** `$state`, `$derived`, `$effect` can be used as if in a Svelte component's `<script>` block.
*   **Reactivity:** State declared with `$state` is reactive. Functions using this state will re-evaluate as expected if they are part of a reactive chain (e.g., called within a `$derived` or `$effect` in a component).
*   **State Sharing:**
    *   You can export state directly if it's an object/array and you only mutate its properties (e.g., `sharedPreferences.theme = 'dark'`).
    *   You **cannot** export state that is directly reassigned (e.g., `let count = $state(0); export { count }; count++` in another function in the same module). This is because the compiler transforms direct references, and this transformation can't span modules.
    *   If you need to export reassigned state, export getter and setter functions instead.

### LLM Guidance

*   **Component Logic:** For UI components, always generate `.svelte` files.
*   **Reusable Reactive Logic:** If the user asks for reusable reactive functions or stateful utilities not tied to a specific component's markup, consider `.svelte.js` or `.svelte.ts`.
*   **State Management:** For simple global state, a `.svelte.ts` file exporting `$state` objects (mutated internally or via exported functions) is a viable Svelte 5 pattern, often simpler than traditional stores for many use cases.
*   **Imports:** Remind the user (or ensure in generated code) that runes are part of the Svelte "language" and do not need to be imported.
*   **File Extensions:** When using runes in `.js`/`.ts` files, ensure the filename ends with `.svelte.js` or `.svelte.ts` so the Svelte compiler processes them correctly.
*   **TypeScript:** If TypeScript is used, encourage `lang="ts"` in `<script>` blocks in `.svelte` files and use `.svelte.ts` for reactive logic files.
```

---

**File: `core_concepts/runes-overview.md`**
```markdown
# Runes Overview

Runes are special symbols in Svelte 5 that control the compiler. They provide a more explicit and powerful way to manage reactivity and component behavior compared to Svelte 4's implicit reactivity.

## What are Runes?

*   **Compiler Instructions:** Think of runes as keywords in the Svelte language. They tell the Svelte compiler how to handle reactivity, props, effects, etc.
*   **Syntax:** Runes have a `$` prefix and look like function calls (e.g., `$state(0)`, `$props()`).
*   **Not Regular Functions:**
    *   They **do not** need to be imported. They are globally available in `.svelte` and `.svelte.js`/`.svelte.ts` files.
    *   They are **not** first-class values. You cannot assign a rune itself to a variable or pass it as an argument.
    *   `let myStateFunc = $state; // INVALID`
    *   `runMyEffect($effect); // INVALID`
*   **Contextual Validity:** Runes are only valid in specific positions (e.g., `$state()` as a variable initializer). The compiler will error if a rune is used incorrectly.

## Why Runes?

Runes were introduced in Svelte 5 to:

1.  **Make Reactivity Explicit:** Clearly indicates which variables are reactive.
2.  **Enable Universal Reactivity:** Allows Svelte's reactive primitives to be used outside of component top-level scopes, including in regular `.svelte.js`/`.svelte.ts` files. This greatly simplifies state management and reusable logic.
3.  **Improve Predictability:** Reduces ambiguity and "magic" associated with Svelte 4's `let` and `$:`.
4.  **Enhance Performance:** Enables more fine-grained reactivity and optimizations.
5.  **Better TypeScript Integration:** Runes are more naturally compatible with TypeScript's type system.

## Common Runes

*   **`$state`**: Declares reactive state. (See `runes/rune-state.md`)
*   **`$derived`**: Declares computed state derived from other reactive state. (See `runes/rune-derived.md`)
*   **`$effect`**: Runs side effects in response to state changes. (See `runes/rune-effect.md`)
*   **`$props`**: Accesses component properties. (See `runes/rune-props.md`)
*   **`$bindable`**: Marks a prop as eligible for two-way binding. (See `runes/rune-bindable.md`)
*   **`$inspect`**: Logs reactive values and their changes during development. (See `runes/rune-inspect.md`)
*   **`$host`**: Accesses the host custom element (when compiling to custom elements). (See `runes/rune-host.md`)

## Legacy Context (Svelte 4 vs. Svelte 5)

*   Runes **did not exist** before Svelte 5.
*   Svelte 4 relied on implicit reactivity for `let` declarations at the component's top level and `$: ` for derived values and side effects. Runes replace these mechanisms in Svelte 5's "runes mode".
*   Svelte 5 can operate in a legacy mode for backward compatibility, but new development should prefer runes.

### LLM Guidance

*   **Default to Runes:** When generating Svelte 5 code, **always** use runes for reactivity, props, and effects.
*   **No Imports:** Do not generate import statements for runes.
*   **Correct Placement:**
    *   `$state()`: Use as an initializer for a `let` variable, or in class field declarations.
    *   `$derived()`: Use as an initializer for a `let` or `const` variable.
    *   `$effect()`: Use as a top-level statement in `<script>` or within functions in `.svelte.js`/`.svelte.ts` files.
    *   `$props()`: Use as an initializer for a `let` variable, typically destructured, at the top-level of a component's `<script>` block.
*   **Distinguish from Stores:** While runes look like `$`-prefixed store subscriptions (e.g., `$myStore`), they are fundamentally different. Runes are compiler instructions for core reactivity, whereas `$store` is a subscription mechanism for store objects.
*   **Error Handling:** If the user attempts to use a rune incorrectly (e.g., assigning it to a variable, calling it outside its valid context), guide them to the correct usage pattern based on the specific rune.
```

---

**File: `runes/rune-state.md`**
```markdown
# State Management with $state

The `$state` rune is Svelte 5's primary mechanism for creating reactive state. When a variable declared with `$state` changes, any part of your application that depends on it will automatically update.

## Purpose

To declare a piece of data as reactive, meaning changes to it should trigger updates in the UI or re-evaluate derived computations and effects.

## Syntax

```javascript
let variableName = $state(initialValue);
// or in a class
class MyClass {
  myField = $state(initialValue);
  constructor(anotherInitialValue) {
    this.anotherField = $state(anotherInitialValue); // First assignment in constructor
  }
}
```

-   `$state` is a rune, not a regular function. It doesn't need to be imported.
-   It's used as an initializer for a `let` variable or a class field.

## Usage & Examples

**Basic Reactive Variable:**

```svelte
<script lang="ts">
	let count = $state(0);

	function increment() {
		count++; // Direct mutation triggers reactivity
	}
</script>

<button onclick={increment}>
	Clicked: {count} times
</button>
<p>Current count: {count}</p>
```

**Deep State (Objects and Arrays):**
`$state` creates deeply reactive proxies for objects and arrays.

```svelte
<script lang="ts">
	let user = $state({ name: 'Alice', age: 30 });
	let todos = $state([{ id: 1, text: 'Learn Svelte', done: false }]);

	function updateUser() {
		user.name = 'Alicia'; // Granular update for user.name
		user.age++;
	}

	function addTodo() {
		// Pushing to the array triggers updates, and the new object is also proxied
		todos.push({ id: todos.length + 1, text: 'Build something cool', done: false });
	}

    function toggleTodo(index: number) {
        todos[index].done = !todos[index].done; // Mutating property of an object in the array
    }
</script>

<p>User: {user.name}, Age: {user.age}</p>
<button onclick={updateUser}>Update User</button>

<ul>
	{#each todos as todo, i}
		<li style:text-decoration={todo.done ? 'line-through' : 'none'} onclick={() => toggleTodo(i)}>
			{todo.text}
		</li>
	{/each}
</ul>
<button onclick={addTodo}>Add Todo</button>
```
**Gotcha with Deep State & Destructuring:** Destructured values from reactive objects are **not** themselves reactive references if the original object's property changes. They are snapshots at the time of destructuring.

```javascript
let user = $state({ name: 'Bob' });
let { name } = user; // `name` here is 'Bob' (a string), not a reactive reference

user.name = 'Robert'; // `user.name` is 'Robert'
console.log(name);    // `name` is still 'Bob'
```

**State in Classes:**
`$state` can be used for class fields or as the first assignment to a property in the `constructor`.

```javascript
// my-todo-class.svelte.ts
export class Todo {
	text = $state('');
	done = $state(false);

	constructor(initialText: string) {
		this.text = initialText; // $state() is implicitly called by the compiler here for the first assignment
	}

	toggle = () => {
		this.done = !this.done;
	}
}
```
**Gotcha with Class Methods:** When passing class methods as event handlers, ensure `this` context is correct. Use an arrow function for the method or wrap the call in an arrow function in the template.
```svelte
<script lang="ts">
    import { Todo } from './my-todo-class.svelte';
    let todoItem = $state(new Todo('My first task'));
</script>

<!-- Correct: using an arrow function in the template -->
<button onclick={() => todoItem.toggle()}>Toggle</button>

<!-- Correct: if `toggle` was defined as `toggle = () => { ... }` in the class -->
<button onclick={todoItem.toggle}>Toggle (if arrow method in class)</button>
```

## `$state.raw`

For objects or arrays where you don't need deep reactivity and want to avoid the overhead of proxies, use `$state.raw`.
Raw state can only be updated by reassigning the variable entirely. Internal mutations have no effect.

```svelte
<script lang="ts">
	let rawUser = $state.raw({ name: 'Charlie', age: 25 });

	function attemptMutation() {
		rawUser.age += 1; // This will NOT trigger reactive updates
		console.log('Attempted rawUser.age:', rawUser.age); // Age changes, but UI won't update
	}

	function reassignUser() {
		// This WILL trigger reactive updates
		rawUser = { name: 'Charles', age: rawUser.age + 1 };
	}
</script>

<p>Raw User: {rawUser.name}, Age: {rawUser.age}</p>
<button onclick={attemptMutation}>Attempt Mutation (No UI Update)</button>
<button onclick={reassignUser}>Reassign User (UI Updates)</button>
```
-   `$state.raw` can contain reactive state (e.g., a raw array of `$state` objects).

## `$state.snapshot`

To get a plain, non-proxied JavaScript object/array from a `$state` proxy, use `$state.snapshot`. This is useful for passing state to external libraries or APIs that don't expect proxies (e.g., `JSON.stringify`, `structuredClone`).

```svelte
<script lang="ts">
	let reactiveCounter = $state({ count: 0 });

	function logSnapshot() {
		const snapshot = $state.snapshot(reactiveCounter);
		console.log(snapshot); // Logs { count: 0 }, not a Proxy
		// console.log(JSON.stringify(reactiveCounter)); // Works, but snapshot is cleaner for other uses
	}
</script>

<button onclick={logSnapshot}>Log Snapshot</button>
```

## Passing State

### Into Functions
JavaScript is pass-by-value. When you pass a primitive `$state` variable (like a number or string) to a function, its current value is passed, not a reactive reference.
```javascript
let count = $state(0);

function displayCount(val) {
  console.log(val); // Logs the value of count at the time of calling
}
displayCount(count); // Passes current value of count

count = 5; // displayCount won't be re-invoked automatically
```
If a function needs to react to changes or access the *current* value of state, you can:
1.  Pass the reactive object/array itself (if it's an object/array).
2.  Pass a getter function: `add(() => a, () => b)`.
3.  Use `$derived` or `$effect` if the function's result or side-effect should be reactive.

### Across Modules
State can be declared in `.svelte.js` or `.svelte.ts` files.
**Rules for exporting state:**
1.  **Allowed:** Exporting a `$state` object/array and mutating its properties from within the module or from importing modules.
    ```typescript
    // file: store.svelte.ts
    export const user = $state({ name: 'Dana' });
    export function changeName(newName: string) {
        user.name = newName;
    }
    ```
2.  **Disallowed:** Directly exporting a `$state` variable that is later reassigned within its defining module.
    ```typescript
    // file: store.svelte.ts
    // export let count = $state(0); // PROBLEM IF REASSIGNED
    // export function increment() { count++; } // This reassignment makes direct export problematic
    ```
    The compiler transforms `count` references, and this transformation doesn't carry across modules.
    **Solution:** Do not reassign it, or do not export it directly (export getters/setters instead).
    ```typescript
    // file: store.svelte.ts
    let count = $state(0);
    export function getCount() { return count; }
    export function increment() { count++; }
    ```

### LLM Guidance

*   **Primary State:** For any local component state that needs to trigger UI updates or other reactive computations when it changes, use `let myVar = $state(initialValue);`.
*   **Direct Interaction:** Treat `$state` variables like normal JavaScript variables. Read from them directly (`myVar`) and write to them directly (`myVar = newValue`, `myVar.prop = newProp`, `myArray.push(item)`). No special setters or getters are usually needed for interaction.
*   **Objects/Arrays:** `$state` makes objects and arrays deeply reactive by default. Mutations to nested properties or array elements will trigger updates.
*   **Classes:** Use `$state` for class fields to make instances reactive. Remember `this` context for methods: prefer arrow functions for methods passed as callbacks or use `() => instance.method()` in templates.
*   **`$state.raw`:** Recommend for large, non-mutated objects/arrays to optimize performance if deep reactivity is unnecessary. Emphasize that updates require full reassignment.
*   **`$state.snapshot`:** Use when needing a plain JS version of a state proxy, especially for external APIs or debugging.
*   **Destructuring:** Warn against destructuring reactive objects if the destructured variables need to stay in sync with the original object's properties. Advise direct property access (`object.property`) instead for reactivity.
*   **Module State:**
    *   For shared state in `.svelte.js`/`.svelte.ts` files:
        *   If exporting an object/array, it's fine to mutate its properties (`shared.foo = ...`).
        *   If a primitive or the entire object/array needs reassignment (`count = ...`), do not export the state variable directly. Export getter and/or setter functions instead.
*   **No Import:** Remind that `$state` (and other runes) are keywords and don't need importing.
```

---

**File: `runes/rune-derived.md`**
```markdown
# Derived State with $derived

The `$derived` rune in Svelte 5 allows you to create reactive values that are computed from other reactive state (created with `$state` or other `$derived` values). When the underlying state changes, the derived value automatically recomputes.

## Purpose

To create values that depend on other reactive state, without manually managing updates. `$derived` ensures that these computations are efficient and only re-run when necessary.

## Syntax

**Short-form (expression):**
```javascript
let derivedValue = $derived(expression);
```

**Long-form (function with `$derived.by`):**
```javascript
let derivedValue = $derived.by(() => {
	// ... complex logic ...
	return computedValue;
});
```

-   `$derived` and `$derived.by` are runes, not regular functions. They don't need to be imported.
-   Used as an initializer for a `let` or `const` variable.

## Usage & Examples

**Basic Derived Value:**

```svelte
<script lang="ts">
	let count = $state(0);
	let doubled = $derived(count * 2); // Recomputes when count changes
	let message = $derived(`Count is ${count}, doubled is ${doubled}.`);

	function increment() {
		count++;
	}
</script>

<button onclick={increment}>Increment</button>
<p>{message}</p>
```
**LLM Note:** Without `$derived`, `doubled` would only be calculated once at component initialization.

**Using `$derived.by` for Complex Logic:**
When the derivation logic is too complex for a single expression, use `$derived.by` with a function.

```svelte
<script lang="ts">
	let items = $state([
		{ name: 'Apple', price: 1, quantity: $state(2) },
		{ name: 'Banana', price: 0.5, quantity: $state(3) }
	]);

	// Calculate total price
	let totalPrice = $derived.by(() => {
		let total = 0;
		for (const item of items) {
			total += item.price * item.quantity;
		}
		return total.toFixed(2);
	});

	function addQuantity(index: number) {
		items[index].quantity++;
	}
</script>

<p>Total Price: ${totalPrice}</p>
{#each items as item, i}
	<div>
		{item.name}: ${item.price} x {item.quantity}
		<button onclick={() => addQuantity(i)}>Add Qty</button>
	</div>
{/each}
```
**Equivalence:** `$derived(expression)` is essentially a shorthand for `$derived.by(() => expression)`.

## Key Concepts

### Dependencies
-   Any reactive state (`$state`, other `$derived`, `$props`) read **synchronously** inside the `$derived(...)` expression or `$derived.by(...)` function becomes a dependency.
-   When a dependency changes, the derived value is marked as "dirty". It will be recalculated the next time it's read.
-   To exclude a reactive value from being a dependency, use `untrack()` from `svelte`. (Rarely needed).

### Side Effects
-   The expression/function inside `$derived` **should be free of side effects**.
-   Svelte disallows state changes (e.g., `count++` or assigning to a `$state` variable) directly inside a derived expression.

### Overriding Derived Values (Optimistic UI)
-   `$derived` values (if declared with `let`) can be temporarily reassigned. This is useful for optimistic UI updates.
-   The derived value will revert to its computed value when its dependencies change, unless overridden again.

```svelte
<script lang="ts">
	let serverLikes = $state(10); // Comes from a prop or API
	let displayLikes = $derived(serverLikes);

	async function likePost() {
		const originalLikes = displayLikes;
		displayLikes++; // Optimistic update

		try {
			// await api.likePost();
			// serverLikes will eventually update from API response,
			// and displayLikes will re-derive from serverLikes.
			// For demo, let's assume serverLikes is updated externally after a delay.
			await new Promise(r => setTimeout(r, 500));
			serverLikes++; // Simulate server update
		} catch (e) {
			displayLikes = originalLikes; // Rollback on error
		}
	}
</script>

<button onclick={likePost}>Like ({displayLikes})</button>
```

### Deriveds and Reactivity of Objects/Arrays
-   Unlike `$state`, `$derived` does **not** convert its returned objects/arrays into deeply reactive proxies. It returns the value as-is.
-   If a `$derived` expression returns an object/array that originated from a `$state` (and is thus already a proxy), mutations to that derived value will affect the original `$state` source.

```svelte
<script lang="ts">
	let items = $state([{ id: 1, name: 'First', done: $state(false) }]);
	let selectedItem = $derived(items[0]); // selectedItem is a reactive proxy from items

	function toggleSelected() {
		if (selectedItem) {
			selectedItem.done = !selectedItem.done; // This mutates items[0].done
		}
	}
</script>

{#if selectedItem}
	<p>Selected: {selectedItem.name} - Done: {selectedItem.done}</p>
	<button onclick={toggleSelected}>Toggle Selected Item</button>
{/if}
<p>Original Item Done State: {items[0]?.done}</p>
```

### Update Propagation (Push-Pull Reactivity)
-   Svelte uses push-pull reactivity.
    -   **Push:** When a `$state` variable changes, all its direct and indirect dependents (derived values, effects) are immediately notified and marked as dirty.
    -   **Pull:** Derived values are only re-evaluated when they are actually read (e.g., in the template or another derived/effect).
-   If a derived value recomputes to a value referentially identical to its previous value, downstream updates depending on it are skipped.

```svelte
<script lang="ts">
	let count = $state(0);
	// `isLarge` only changes its boolean value when count crosses 10.
	// The <p> below will only re-render when `isLarge` actually changes from true to false or vice-versa.
	let isLarge = $derived(count > 10);
</script>

<button onclick={() => count++}>Count: {count}</button>
<p>Is count large? {isLarge}</p>
```

### Classes
`$derived` can mark class fields.
```javascript
// my-derived-class.svelte.ts
class UserProfile {
    firstName = $state('Jane');
    lastName = $state('Doe');
    fullName = $derived(`${this.firstName} ${this.lastName}`);
}
```

### LLM Guidance

*   **Use for Computed Values:** Whenever a value needs to be calculated based on one or more `$state` or `$props` variables, `$derived` is the correct rune.
*   **Purity:** Emphasize that `$derived` expressions/functions should be pure (no side effects). Do not generate code that modifies `$state` variables inside a `$derived` block.
*   **`$derived.by`:** For multi-line computations or logic involving loops/conditionals to compute a value, use `$derived.by(() => { ... });`.
*   **No Manual Updates:** The LLM should not try to manually update derived values based on dependency changes; this is `$derived`'s job.
*   **Optimistic UI:** If optimistic UI is needed, declare the `$derived` value with `let` and show how it can be temporarily overridden, while explaining it will snap back to the computed value if dependencies change.
*   **Object/Array Reactivity:** Clarify that `$derived` itself doesn't make its return value reactive if it wasn't already. If it returns a reactive proxy (from `$state`), then mutations are possible and will affect the source.
*   **Read-Only Preference:** Generally, declare derived values with `const` unless optimistic UI or other intentional overriding is required.
*   **Avoid `$effect` for Derivations:** If the goal is to compute a new value based on existing state, `$derived` is always preferred over using `$effect` to set another `$state` variable. (See "When not to use `$effect`" in `rune-effect.md`).
```

---

**File: `runes/rune-effect.md`**
```markdown
# Side Effects with $effect

The `$effect` rune in Svelte 5 is used to run side effects in response to changes in reactive state. These effects run in the browser, not during server-side rendering.

## Purpose

To perform actions that interact with the outside world or browser APIs when state changes, such as:
-   Calling third-party libraries.
-   Manually manipulating the DOM (e.g., drawing on a `<canvas>`).
-   Making network requests.
-   Setting up and tearing down event listeners or timers.

## Syntax

```javascript
$effect(() => {
	// Code to run when dependencies change
	// This function can optionally return a cleanup function

	return () => {
		// Cleanup logic (runs before the effect re-runs, or when the component/effect is destroyed)
	};
});
```

-   `$effect` is a rune, not a regular function. It doesn't need to be imported.
-   It takes a function as an argument.

## Usage & Examples

**Basic Effect (Logging):**

```svelte
<script lang="ts">
	let count = $state(0);

	$effect(() => {
		console.log(`The count is now: ${count}`);
		// This effect re-runs whenever `count` changes.
	});
</script>

<button onclick={() => count++}>Increment: {count}</button>
```

**Effect with Cleanup (Interval Timer):**

```svelte
<script lang="ts">
	let intervalMs = $state(1000);
	let tickCount = $state(0);

	$effect(() => {
		console.log(`Setting up interval with ${intervalMs}ms`);
		const intervalId = setInterval(() => {
			tickCount++;
			console.log('Tick!', tickCount);
		}, intervalMs);

		// Cleanup function:
		// Runs when `intervalMs` changes (before the effect re-runs with the new intervalMs)
		// or when the component containing this effect is destroyed.
		return () => {
			console.log(`Clearing interval with ${intervalMs}ms`);
			clearInterval(intervalId);
		};
	});
</script>

<p>Tick Count: {tickCount}</p>
<button onclick={() => intervalMs /= 2}>Faster</button>
<button onclick={() => intervalMs *= 2}>Slower</button>
```

## Key Concepts

### Lifecycle
-   Effects run **after** the component has been mounted to the DOM.
-   They run in a [microtask](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide) after state changes and after any DOM updates have been applied.
-   Re-runs are batched (multiple state changes in one tick won't cause multiple separate runs).
-   **Cleanup Function:** If an effect returns a function, this "teardown" or "cleanup" function is executed:
    1.  Immediately before the effect re-runs due to dependency changes.
    2.  When the effect is destroyed (e.g., component unmounts, or parent effect re-runs if nested).

### Dependencies
-   `$effect` automatically tracks reactive values (`$state`, `$derived`, `$props`) that are **synchronously** read inside its function body (or in functions called synchronously from within it).
-   When these dependencies change, the `$effect` schedules a re-run.
-   **Asynchronous Reads:** Values read asynchronously (e.g., after `await`, inside `setTimeout`, `Promise.then`) are **not** tracked as dependencies.
    ```typescript
    $effect(() => {
        const currentDocumentTitle = document.title; // Tracked if `document.title` was from a reactive source
        setTimeout(() => {
            console.log(someState); // `someState` read here is NOT a dependency of the effect
        }, 100);
    });
    ```
-   **Conditional Dependencies:** An effect only depends on values read during its *last* execution. If a conditional block (`if`) prevents a reactive value from being read, that value is not a dependency until the condition changes and it *is* read.
-   **Object Properties vs. Object Itself:**
    *   Reading a property (`state.value`): The effect depends on `state.value`.
    *   Reading the object itself (`state;`): The effect runs once (if `state` is never reassigned). It does *not* re-run if properties of `state` mutate, unless `state` itself is a `$derived` value (which creates a new object reference on change).
-   Use `untrack()` from `svelte` to read a reactive value inside an effect *without* making it a dependency.

### `$effect.pre`
-   Runs **before** DOM updates, unlike the standard `$effect` which runs after.
-   Useful for tasks like measuring DOM elements before they change or auto-scrolling.
-   Works exactly like `$effect` regarding dependencies and cleanup.

```svelte
<script lang="ts">
	import { tick } from 'svelte';
	let divElement = $state<HTMLDivElement | undefined>();
	let messages = $state<string[]>(['Hello']);

	$effect.pre(() => {
		if (!divElement) return;
		messages.length; // Track `messages.length` as a dependency

		// If nearly scrolled to bottom, autoscroll after DOM update
		if (divElement.offsetHeight + divElement.scrollTop > divElement.scrollHeight - 20) {
			tick().then(() => { // `tick()` waits for DOM updates
				divElement.scrollTo(0, divElement.scrollHeight);
			});
		}
	});
</script>

<div bind:this={divElement} style="height:100px; overflow:auto;">
	{#each messages as message}<p>{message}</p>{/each}
</div>
<button onclick={() => messages = [...messages, `Message ${messages.length + 1}`]}>Add</button>
```

### `$effect.tracking`
-   An advanced rune: `$effect.tracking()` returns `true` if called within a tracking context (like an effect or template expression) and `false` otherwise.
-   Useful for creating custom reactive abstractions.

### `$effect.root`
-   An advanced rune: Creates a non-tracked scope that doesn't auto-cleanup.
-   Effects created inside `$effect.root` are not tied to a component's lifecycle unless manually managed.
-   Returns a `destroy` function to manually clean up the root scope and its nested effects.
-   Allows creating effects outside component initialization.

```javascript
const destroyRootEffect = $effect.root(() => {
	// This $effect is managed by the $effect.root
	$effect(() => {
		console.log('Effect inside root');
		return () => console.log('Cleaning up effect inside root');
	});

	return () => {
		console.log('Cleaning up root effect itself');
		// All effects created within this $effect.root are destroyed here
	};
});

// Later...
// destroyRootEffect();
```

### When NOT to use `$effect` (Important Gotcha)
-   **Avoid updating state inside effects if possible.** This can lead to convoluted logic and infinite loops.
-   **Do not use `$effect` to synchronize state (derive values).** Use `$derived` instead.
    *   **Incorrect:**
        ```javascript
        let count = $state(0);
        let doubled = $state(0);
        $effect(() => { doubled = count * 2; }); // BAD: Use $derived
        ```
    *   **Correct:**
        ```javascript
        let count = $state(0);
        let doubled = $derived(count * 2);
        ```
-   For complex two-way data flows (e.g., two inputs controlling each other based on a total), prefer event callbacks or [function bindings](directives/directive-bind.md#function-bindings) over multiple effects trying to sync values.
-   If you *must* update state within an effect and risk an infinite loop (because the effect reads the same state it writes), use `untrack()` for the read operation that should not trigger re-runs.

### LLM Guidance

*   **Primary Use:** Generate `$effect` for side effects reacting to state changes (DOM manipulation, API calls, logging, timers, third-party lib integration).
*   **No SSR:** Remind the user that `$effect` only runs in the browser. Any code inside `$effect` that needs to be SSR-compatible must have fallbacks or be structured differently.
*   **Cleanup Functions:** If an effect sets up anything that needs to be torn down (event listeners, timers, subscriptions, third-party instances), **always** return a cleanup function from the effect.
*   **Dependencies are Automatic:** Do not manually list dependencies. The LLM should understand that synchronous reads of reactive state create dependencies.
*   **Asynchronous Code:** Values read after `await` or in `setTimeout`/`Promise.then` callbacks within an effect are *not* dependencies. If an effect needs to re-run based on a value used asynchronously, that value must also be read *synchronously* earlier in the effect, or a separate effect might be needed.
*   **Avoid State Setting in Effects:** Strongly discourage setting `$state` variables inside an `$effect`. If it seems necessary, first question if `$derived` is more appropriate. If state setting is unavoidable, guide the user to `untrack()` to prevent infinite loops if the effect reads and writes the same state.
*   **`$effect.pre` vs. `$effect`:**
    *   Use `$effect.pre` for actions that must happen *before* DOM updates (e.g., reading element dimensions before they change).
    *   Use standard `$effect` for actions that happen *after* DOM updates.
*   **`$effect.root`:** Reserve for advanced use cases like library building or manually managed effect scopes outside component lifecycles.
*   **Prefer `$derived` for Computed Values:** If the goal is to compute a new reactive value based on other state, **always** use `$derived`. Do not use `$effect` to write to another `$state` variable.
```

---

**File: `runes/rune-props.md`**
```markdown
# Component Properties with $props

The `$props` rune is Svelte 5's mechanism for a component to receive properties (props) from its parent.

## Purpose

To define the inputs a component accepts, allowing data to be passed from a parent component to a child component.

## Syntax

Props are typically destructured from the result of `$props()`.

```javascript
// Inside MyComponent.svelte
<script lang="ts">
	let { prop1, prop2 = 'defaultValue', ...restProps } = $props();
	// `prop1` is required (or will be undefined if not passed)
	// `prop2` has a default value if not passed or passed as undefined
	// `restProps` will contain all other props passed to the component
</script>
```

-   `$props` is a rune, not a regular function. It doesn't need to be imported.
-   It must be used as a variable declaration initializer at the top level of a component's instance `<script>`.

## Usage & Examples

**Parent Component (`App.svelte`):**
```svelte
<!--- file: App.svelte --->
<script lang="ts">
	import MyComponent from './MyComponent.svelte';
	let dynamicName = $state("World");
</script>

<MyComponent prop1={42} userName={dynamicName} class="my-custom-class" data-id="123" />
<MyComponent prop1={100} /> <!-- prop2 will use its default, userName will be undefined -->
```

**Child Component (`MyComponent.svelte`):**
```svelte
<!--- file: MyComponent.svelte --->
<script lang="ts">
	// Destructuring $props()
	let {
		prop1,
		prop2 = 'default value for prop2', // Fallback value
		userName,
		class: className, // Renaming 'class' prop to 'className'
		...otherProps // Capturing rest props
	} = $props();

	// You can also get all props as a single object, though less common
	// let allProps = $props();
</script>

<div class={className}>
	<p>Prop 1: {prop1}</p>
	<p>Prop 2: {prop2}</p>
	<p>User Name: {userName || 'Guest'}</p>
	<p>Other props:</p>
	<ul>
		{#each Object.entries(otherProps) as [key, value]}
			<li>{key}: {String(value)}</li>
		{/each}
	</ul>
</div>
```

## Key Concepts

### Fallback Values
Use standard JavaScript destructuring default values.
```javascript
let { message = 'Hello!' } = $props();
```
-   The fallback is used if the parent does not pass the prop or passes `undefined`.
-   Fallback values are **not** turned into reactive state proxies (unless they are themselves `$state` objects passed in).

### Renaming Props
Use standard JavaScript destructuring renaming. This is essential for props that are JavaScript keywords (like `class`) or invalid identifiers.
```javascript
let { class: cssClass, 'data-test-id': testId } = $props();
```

### Rest Props (`...rest`)
Capture all props not explicitly destructured using the rest property syntax.
```javascript
let { knownProp1, knownProp2, ...rest } = $props();
// `rest` contains all other props, useful for forwarding to a child element/component
// e.g., <input {...rest} />
```

### Updating Props (from Parent) & Overriding Props (in Child)
-   When a parent component changes a prop value passed to a child, the child's reference to that prop updates automatically.
-   A child component can temporarily **reassign** a prop value locally. This is useful for ephemeral state or optimistic UI. The prop will revert to the parent-supplied value if the parent re-sends it or if other dependencies cause a re-render related to that prop.

```svelte
<!--- file: Child.svelte --->
<script lang="ts">
	let { count } = $props(); // `count` comes from parent
</script>

<p>Parent Count (updates if parent changes): {count}</p>
<button onclick={() => count++}>Increment Child's View of Count (local override): {count}</button>
```
-   **Important:** You should **not mutate** props that are objects or arrays directly in the child *unless* they are explicitly marked as `$bindable` (see `runes/rune-bindable.md`).
    *   Mutating a non-bindable prop object passed from the parent (if it's a reactive `$state` proxy from the parent) **will** affect the parent's state but Svelte will issue an `ownership_invalid_mutation` warning because the child is modifying state it doesn't "own."
    *   Mutating a regular (non-proxy) object prop or a fallback object has no reactive effect on the parent.

### Type Safety
Annotate props using TypeScript or JSDoc.
**TypeScript:**
```svelte
<script lang="ts">
	interface MyProps {
		name: string;
		age?: number; // Optional prop
	}
	let { name, age }: MyProps = $props();
</script>
```
**JSDoc:**
```svelte
<script>
	/** @type {{ name: string, age?: number }} */
	let { name, age } = $props();
</script>
```
-   Svelte provides `svelte/elements` for native DOM element attribute types (e.g., `HTMLButtonAttributes`).

### `$props.id()`
-   Added in Svelte 5.20.0.
-   `const uniqueId = $props.id();`
-   Generates an ID unique to the component instance, consistent between server and client (for hydration).
-   Useful for linking elements via attributes like `for` and `aria-labelledby`.

```svelte
<script lang="ts">
	const uid = $props.id();
</script>

<label for="{uid}-name">Name:</label>
<input id="{uid}-name" type="text" />
```

### LLM Guidance

*   **Receiving Data:** When a component needs to receive data from a parent, use `let { ... } = $props();`.
*   **Defaults:** Encourage using default values in destructuring for optional props: `let { optionalProp = 'default' } = $props();`.
*   **Renaming:** If a prop name clashes with a JS keyword (e.g., `class`), instruct the LLM to use renaming: `let { class: className } = $props();`.
*   **Rest Props:** For forwarding attributes (common in wrapper components), use rest props: `let { specificProp, ...rest } = $props();` and then spread `rest` onto an element: `<div {...rest}>`.
*   **Type Safety:**
    *   If TypeScript is context, always generate type annotations for `$props()`: `interface Props { ... } let { ... }: Props = $props();`.
    *   Refer to `svelte/elements` for typing props that correspond to HTML attributes.
*   **Mutability Warning:**
    *   Emphasize that child components should generally treat props as read-only.
    *   Local reassignment of a prop variable is okay for temporary overrides.
    *   Mutating object/array props directly in the child is discouraged unless the prop is `$bindable`. If it happens with a reactive proxy from parent, warn about `ownership_invalid_mutation`.
*   **`$props.id()`:** For generating unique IDs within a component instance for accessibility attributes (like `for`, `aria-labelledby`), use `$props.id()`.
*   **Avoid `export let`:** In Svelte 5 runes mode, `export let` is for legacy components. `$props()` is the standard.
```

---

**File: `markup_and_templates/event-handling.md`**
```markdown
# Event Handling in Svelte 5

Svelte 5 changes how DOM events are handled compared to Svelte 4. Event handlers are now treated like regular HTML attributes.

## Purpose

To execute JavaScript code in response to user interactions (like clicks, key presses, mouse movements) or other DOM events.

## Syntax

Event handlers are attributes prefixed with `on`, followed by the event name (all lowercase for standard DOM events).

```svelte
<element oneventname={handlerFunction} />
```
Or inline:
```svelte
<element oneventname={() => { /* do something */ }} />
```

-   `oneventname`: e.g., `onclick`, `oninput`, `onkeydown`.
-   `handlerFunction`: A JavaScript function that will be called when the event occurs. The event object is automatically passed as the first argument.

## Usage & Examples

**Basic Click Handler:**
```svelte
<script lang="ts">
	let count = $state(0);

	function handleClick(event: MouseEvent) {
		console.log('Button clicked!', event);
		count++;
	}
</script>

<button onclick={handleClick}>Click me</button>
<p>Count: {count}</p>
```

**Inline Handler:**
```svelte
<script lang="ts">
	let message = $state('Hello');
</script>

<input
	value={message}
	oninput={(event) => message = (event.target as HTMLInputElement).value}
/>
<p>Message: {message}</p>
```

**Shorthand Syntax (if handler name matches prop name):**
If you have a prop named `onclick` (for example), you can use shorthand.
```svelte
<script lang="ts">
	let { onclick } = $props(); // Assuming parent passes an onclick handler
</script>

<button {onclick}>Click via Prop</button>
```
More commonly, if you define a local function with the exact name of the event attribute:
```svelte
<script lang="ts">
    function onclick() {
        console.log('Button was clicked using shorthand');
    }
</script>
<button {onclick}>Shorthand Click</button>
```

**Case Sensitivity:**
Event attributes are case-sensitive.
- `onclick` listens to the standard `click` event.
- `onMyCustomEvent` would listen to a custom event named `MyCustomEvent`.

## Event Modifiers (Legacy Context & Svelte 5 Approach)

In Svelte 4, `on:` directives supported modifiers like `on:click|preventDefault|once={...}`. These are **not** directly supported on Svelte 5's event attributes.

**Svelte 5 Approach:**
-   Implement modifier logic directly within the handler function.
    ```svelte
    <script lang="ts">
        function handleSubmit(event: SubmitEvent) {
            event.preventDefault(); // Equivalent of |preventDefault
            console.log('Form submitted without page reload');
            // ... further logic ...
            // To achieve |once, you'd manage state within the component or use a wrapper.
        }
    </script>
    <form onsubmit={handleSubmit}>
        <button type="submit">Submit</button>
    </form>
    ```
-   **`capture` modifier:** Add `capture` to the event name: `onclickcapture={handler}`.
-   **`passive`, `nonpassive`:** These are more advanced. If truly needed, an [action (`use:`)](directives/directive-use-actions.md) or [`{@attach}`](markup_and_templates/attach-tag.md) would be required to manually `addEventListener` with specific options. Svelte defaults to passive listeners for `touchstart` and `touchmove` for performance.
-   **Wrapper functions for modifiers:**
    ```javascript
    function once(fn) {
      let called = false;
      return function(...args) {
        if (!called) {
          called = true;
          fn.apply(this, args);
        }
      };
    }
    // <button onclick={once(myActualHandler)}>Click once</button>
    ```

## Event Delegation

Svelte uses event delegation for many common events to improve performance and reduce memory usage. A single listener is attached at the application root.

**Delegated Events Include:** `click`, `input`, `keydown`, `mousedown`, `pointerdown`, etc. (see full list in original docs).

**Gotchas for Delegated Events:**
1.  **Manual Dispatch:** If manually dispatching an event that Svelte delegates, ensure you set `{ bubbles: true }` for it to reach the root listener.
2.  **`stopPropagation()`:**
    *   Using `event.stopPropagation()` in a handler for a delegated event might prevent other Svelte handlers higher up or at the root from firing.
    *   If using `addEventListener` directly alongside Svelte's declarative handlers, be mindful of `stopPropagation()`. Prefer using `import { on } from 'svelte/events';` for manual listeners to ensure correct behavior with Svelte's delegation.

## Component Events (Callback Props)

In Svelte 5, components "dispatching" events is achieved by accepting **callback props**. The `createEventDispatcher` from Svelte 4 is deprecated.

**Child Component (`CustomButton.svelte`):**
```svelte
<!--- file: CustomButton.svelte --->
<script lang="ts">
	// Parent will pass an `onCustomClick` function
	let { label = "Click Me", onCustomClick }: {
        label?: string;
        onCustomClick?: (payload: { timestamp: number }) => void;
    } = $props();

	function handleClick() {
		if (onCustomClick) {
			onCustomClick({ timestamp: Date.now() });
		}
	}
</script>

<button onclick={handleClick}>{label}</button>
```

**Parent Component (`App.svelte`):**
```svelte
<!--- file: App.svelte --->
<script lang="ts">
	import CustomButton from './CustomButton.svelte';

	function handleChildClick(detail: { timestamp: number }) {
		console.log('CustomButton clicked at:', new Date(detail.timestamp));
	}
</script>

<CustomButton label="Notify Parent" onCustomClick={handleChildClick} />
```

## LLM Guidance

*   **Syntax:** Use attribute syntax for event handlers: `onclick={handler}`.
*   **Lowercase:** For standard DOM events, ensure the event name part (e.g., `click` in `onclick`) is all lowercase.
*   **Event Object:** The first parameter of the handler function is the `Event` object. Type it appropriately if using TypeScript (e.g., `MouseEvent`, `KeyboardEvent`).
*   **Modifiers:**
    *   For `preventDefault`, `stopPropagation`, etc., implement this logic inside the handler function itself.
    *   For `capture`, use `oneventnamecapture={handler}` (e.g., `onclickcapture`).
    *   Avoid generating Svelte 4 style `|modifier` syntax.
*   **Component Events:**
    *   Instead of `createEventDispatcher`, components should accept callback functions as props (e.g., a prop named `onSomethingHappen`).
    *   The child component calls this prop function when the "event" occurs, passing any necessary data as arguments.
    *   Guide users to this pattern if they ask about `dispatchEvent` or `on:customEvent`.
*   **Event Delegation:** Be aware of it, but usually, it's an internal Svelte detail. If the user is doing manual event dispatching or complex `stopPropagation`, highlight the implications.
*   **Multiple Handlers:** Svelte 4 allowed multiple `on:click` directives. Svelte 5 (like HTML) only allows one attribute of a given name. If multiple actions need to occur, they should be called from a single handler function:
    ```svelte
    <button onclick={(e) => { handlerOne(e); handlerTwo(e); }}>Execute Both</button>
    ```
*   **Forwarding Events:** To forward a DOM event from an element within a component to the component's consumer, define a callback prop (e.g., `onclick`) and assign it to the element's event attribute (`<button onclick={props.onclick}>`).
```

---

**File: `markup_and_templates/snippets.md`**
```markdown
# Snippets in Svelte 5

Snippets, introduced in Svelte 5, are a powerful way to define reusable chunks of markup within or between components. They replace and enhance the functionality of Svelte 4's slots.

## Purpose

-   Create reusable UI fragments.
-   Pass markup from a parent component to a child component (similar to slots).
-   Define sections of UI that can be conditionally or repeatedly rendered.
-   Allow child components to pass data back to the snippet's context.

## Syntax

**Defining a Snippet:**
```svelte
{#snippet snippetName(param1, param2, ...)}
	<!-- Markup using param1, param2, etc. -->
	<p>Hello, {param1}!</p>
{/snippet}
```
-   `snippetName`: The identifier for the snippet.
-   `param1, param2, ...`: Optional parameters the snippet can accept. These can have default values and be destructured. Rest parameters (`...rest`) are NOT allowed.

**Rendering a Snippet:**
Use the `{@render ...}` tag:
```svelte
{@render snippetName(arg1, arg2)}
```

## Usage & Examples

**Basic Reusable Snippet:**
```svelte
<script lang="ts">
	let name = $state("World");
</script>

{#snippet greeting(personName: string, punctuation = '!')}
	<p>Hello, {personName}{punctuation}</p>
{/snippet}

{@render greeting(name)}             <!-- Renders: <p>Hello, World!</p> -->
{@render greeting("Alice", ".")}    <!-- Renders: <p>Hello, Alice.</p> -->
{@render greeting("Bob")}            <!-- Renders: <p>Hello, Bob!</p> -->
```

**Passing Snippets to Components (like Slots):**

**Child Component (`Card.svelte`):**
```svelte
<!--- file: Card.svelte --->
<script lang="ts">
	import type { Snippet } from 'svelte';

	// Define props that expect snippets
	let {
		header,
		children, // Default/main content snippet
		footer
	}: {
		header?: Snippet; // Optional header snippet
		children: Snippet<[string]>; // Children snippet expecting a string param
		footer?: Snippet;
	} = $props();

	let cardId = $state("card-123");
</script>

<div class="card">
	<header>
		{#if header}
			{@render header()}
		{:else}
			<p>Default Header</p>
		{/if}
	</header>
	<main>
		<!-- Pass data (cardId) to the children snippet -->
		{@render children(cardId)}
	</main>
	<footer>
		<!-- Optional rendering of footer -->
		{@render footer?.()}
	</footer>
</div>
```

**Parent Component (`App.svelte`):**
```svelte
<!--- file: App.svelte --->
<script lang="ts">
	import Card from './Card.svelte';
</script>

<Card>
	<!-- This implicitly becomes the 'children' snippet -->
	{#snippet children(idFromCard: string)}
		<p>This is the main content for card {idFromCard}.</p>
		<p>It receives data from the Card component.</p>
	{/snippet}

	<!-- Named snippet for 'header' -->
	{#snippet header()}
		<h2>Card Title</h2>
	{/snippet}

	<!-- Named snippet for 'footer' -->
	{#snippet footer()}
		<small>&copy; 2024 My App</small>
	{/snippet}
</Card>

<hr/>

<!-- Card without header/footer, children snippet defined inline -->
<Card>
    {(id) => `Content for card ${id} using inline snippet definition!`}
</Card>
```

## Key Concepts

### Scope
-   Snippets can access variables from their outer lexical scope (e.g., from the component's `<script>` or an enclosing `{#each}` block).
-   Snippets are "visible" to siblings and children of siblings within the same lexical scope. They cannot be rendered from outside their defining scope unless passed as props.

### Implicit `children` Snippet
-   Any non-`{#snippet ...}` content placed directly inside component tags implicitly becomes a snippet named `children`.
-   A component can access this via `let { children } = $props();` and render it using `{@render children()}`.
-   You cannot have an explicit prop named `children` if you also use implicit children content.

### Passing Data to Snippets (like `let:` in Slots)
-   When rendering a snippet from a child component (e.g., `{@render children(someData)}`), the data (`someData`) is passed to the snippet definition in the parent.
-   The parent defines the snippet to accept this data: `{#snippet children(dataFromChild) ...}`.

### Optional Snippet Props & Rendering
-   If a snippet prop might not be provided, use optional chaining with `{@render snippetName?.()}`.
-   Alternatively, use an `{#if snippetName} {@render snippetName()} {:else} fallback {/if}` block.

### Typing Snippets
Use the `Snippet` type from `'svelte'`.
```typescript
import type { Snippet } from 'svelte';

// Snippet with no parameters
let mySnippet: Snippet;

// Snippet with one string parameter and one optional number parameter
let complexSnippet: Snippet<[string, number?]>;

// In $props
let { userCard }: { userCard: Snippet<[{ name: string; age: number }]> } = $props();
```
The type argument to `Snippet` is a tuple representing the parameter types.

### Exporting Snippets
-   Snippets declared at the top level of a `.svelte` file can be exported from a `<script module>` for use in other components.
-   Condition: The exported snippet must not reference any declarations from a non-module `<script>` block (instance script).

**`shared-ui.svelte`:**
```svelte
<!--- file: shared-ui.svelte --->
<script module lang="ts">
	export { simpleMessage };
</script>

{#snippet simpleMessage(text: string)}
	<div class="message">{text}</div>
{/snippet}
```
**`App.svelte`:**
```svelte
<!--- file: App.svelte --->
<script lang="ts">
	import { simpleMessage } from './shared-ui.svelte';
</script>

{@render simpleMessage("Exported snippet!")}
```

### Programmatic Snippets
Advanced use: `createRawSnippet` from `svelte` can create snippets programmatically.

### Snippets vs. Svelte 4 Slots
-   Snippets are the Svelte 5 replacement for slots.
-   Slots are deprecated but continue to work in Svelte 5 for backward compatibility.
-   You can pass snippets to a component that uses legacy `<slot>` tags. The default snippet becomes `<slot />`, and named snippets map to `<slot name="xxx" />`.
-   You **cannot** pass legacy slot syntax to a component that expects snippets (i.e., uses `{@render ...}`).

### LLM Guidance

*   **Default for Content Projection:** When a component needs to accept and render arbitrary markup from its parent, instruct the LLM to use snippets.
*   **`children` Snippet:** For simple, single content areas, use the implicit `children` snippet pattern:
    *   Parent: `<Child>Markup here</Child>`
    *   Child: `let { children } = $props(); ... {@render children?.()}`
*   **Named Snippets:** For multiple, distinct content areas, use named snippets:
    *   Parent: `<Child> {#snippet header()}...{/snippet} {#snippet footer()}...{/snippet} </Child>`
    *   Child: `let { header, footer } = $props(); ... {@render header?.()} ... {@render footer?.()}`
*   **Data Passing:**
    *   To pass data *from the child component to the snippet provided by the parent* (like `let:` in Svelte 4 slots):
        *   Child: `{@render mySnippetProp(dataForSnippet)}`
        *   Parent: `<Child> {#snippet mySnippetProp(dataFromChild)} <p>{dataFromChild}</p> {/snippet} </Child>`
*   **Render Tag:** Always use `{@render ...}` to render snippets. Do not just put `{snippetVariable}` in the markup, as that would stringify the snippet object.
*   **Optional Rendering:** If a snippet prop is optional, LLM should use `{@render propName?.()}` or an `{#if propName}` block.
*   **Typing:** If in a TypeScript context, strongly encourage typing snippet props using `import type { Snippet } from 'svelte';`.
*   **Migration from Slots:** When asked to migrate Svelte 4 slots to Svelte 5, guide towards this snippet pattern.
    *   `<slot />` -> `{@render children?.()}` (with `children` prop)
    *   `<slot name="foo" />` -> `{@render foo?.()}` (with `foo` prop)
    *   `<slot item={data} />` and `let:item={val}` -> `{@render children(data)}` and `{#snippet children(val)}...{/snippet}`.
*   **No Rest Parameters:** Snippets cannot have rest parameters (`...args`). If multiple dynamic values are needed, pass them as an array or object.
```

---

**File: `directives/directive-bind.md`**
```markdown
# Two-Way Data Binding with `bind:`

The `bind:` directive in Svelte allows for two-way data binding, meaning changes to a variable in your script update an element's property, and changes to that element's property (e.g., user input) update the variable in your script.

## Purpose

To synchronize a variable in your component's script with a property of an HTML element or a prop of a child component.

## Syntax

**Element Binding:**
```svelte
<element bind:property={variableName} />
```
Shorthand (if `property` and `variableName` are the same):
```svelte
<element bind:propertyName />
```

**Component Binding:**
```svelte
<Component bind:propName={variableName} />
```
Requires the child component to mark `propName` as [`$bindable`](../runes/rune-bindable.md).

**Function Binding (Svelte 5.9.0+):**
For more control over the binding logic, including validation or transformation.
```svelte
<element bind:property={
	() => getterExpression,  // How to get the value for the element
	(value) => setterLogic(value) // How to update the script variable from the element
} />
```

## Usage & Examples

**Binding to an Input's Value:**
```svelte
<script lang="ts">
	let name = $state("world");
</script>

<input bind:value={name} placeholder="Enter your name" />
<!-- Shorthand equivalent: <input bind:value /> if variable was also named `value` -->
<p>Hello, {name}!</p>
```
-   If `name` changes in the script, the input field updates.
-   If the user types in the input field, the `name` variable updates.

**Binding to a Checkbox's `checked` State:**
```svelte
<script lang="ts">
	let isAgreed = $state(false);
</script>

<label>
	<input type="checkbox" bind:checked={isAgreed} />
	I agree to the terms.
</label>

{#if isAgreed}
	<p>Thank you for agreeing!</p>
{/if}
```

**Binding to a Component Prop:**
(Requires `MyFormInput.svelte` to use `$bindable` for its `value` prop)
```svelte
<!--- Parent.svelte --->
<script lang="ts">
	import MyFormInput from './MyFormInput.svelte';
	let email = $state('');
</script>

<MyFormInput bind:value={email} type="email" label="Email Address" />
<p>Entered email: {email}</p>
```
```svelte
<!--- MyFormInput.svelte --->
<script lang="ts">
	let {
		label,
		type = 'text',
		value = $bindable('') // Mark `value` as bindable
	} = $props<{
        label: string;
        type?: string;
        value?: string;
    }>();
</script>

<label>
	{label}:
	<input {type} bind:value />
</label>
```

**Function Binding for Transformation:**
```svelte
<script lang="ts">
	let numericString = $state("0"); // Store as string internally
	const MAX_VALUE = 100;

	// Derived state for numeric value, for display or other logic
	let numericValue = $derived(parseInt(numericString, 10) || 0);
</script>

<input
	type="number"
	bind:value={
		() => numericString, // Getter: provide the string value to the input
		(v) => {             // Setter: when input changes
			let num = parseInt(v, 10);
			if (isNaN(num)) num = 0;
			if (num > MAX_VALUE) num = MAX_VALUE;
			numericString = String(num); // Update internal string state
		}
	}
/>
<p>Stored String: "{numericString}"</p>
<p>Numeric Value: {numericValue}</p>
<p>Progress: <progress value={numericValue} max={MAX_VALUE}></progress></p>
```

## Specific Element Bindings

Svelte provides specialized `bind:` targets for various HTML elements:

| Element/Type           | Binding            | Notes                                                                          |
| ---------------------- | ------------------ | ------------------------------------------------------------------------------ |
| `<input>` (text, etc.) | `bind:value`       | Coerces to number for `type="number"` / `type="range"`. `undefined` if empty/invalid. Supports `defaultValue` for form resets. |
| `<input type="checkbox">`| `bind:checked`     | Boolean. Supports `defaultChecked` for form resets.                            |
| `<input type="checkbox">`| `bind:indeterminate`| Boolean, independent of `checked`.                                             |
| `<input type="radio/checkbox">` | `bind:group`    | Binds to a shared variable (radio) or an array of values (checkbox group).  |
| `<input type="file">`  | `bind:files`       | `FileList` object. To clear, assign `new DataTransfer().files`.               |
| `<select>`             | `bind:value`       | Can be any value for `<option value={...}>`. Array for `multiple`. Supports `selected` attribute on options for form resets. |
| `<textarea>`           | `bind:value`       |                                                                                |
| `<audio>`, `<video>`   | `bind:currentTime`, `bind:paused`, `bind:volume`, `bind:playbackRate`, `bind:muted` (two-way) <br/> `bind:duration`, `bind:buffered`, `bind:seekable`, `bind:seeking`, `bind:ended`, `bind:readyState`, `bind:played` (readonly) <br/> `<video>` also: `bind:videoWidth`, `bind:videoHeight` (readonly) | |
| `<img>`                | `bind:naturalWidth`, `bind:naturalHeight` | Readonly.                                                                  |
| `<details>`            | `bind:open`        | Boolean.                                                                       |
| Content Editable       | `bind:innerHTML`, `bind:innerText`, `bind:textContent` | For elements with `contenteditable="true"`.                      |
| Any Visible Element    | `bind:clientWidth`, `bind:clientHeight`, `bind:offsetWidth`, `bind:offsetHeight`, `bind:contentRect`, etc. | Readonly, measured with `ResizeObserver`. Element must not be `display:inline`. |
| Any Element/Component  | `bind:this`        | Gets a direct reference to the DOM node or component instance.               |

### `bind:this`
Used to get a reference to a DOM element or a component instance.
```svelte
<script lang="ts">
	let myCanvas: HTMLCanvasElement | undefined;
	let myCustomComponent: import('./MyCustomComponent.svelte').default | undefined;

	$effect(() => {
		if (myCanvas) {
			const ctx = myCanvas.getContext('2d');
			// ... draw on canvas
		}
		if (myCustomComponent) {
			// myCustomComponent.someExportedFunction();
		}
	});
</script>

<canvas bind:this={myCanvas}></canvas>
<MyCustomComponent bind:this={myCustomComponent} />
```
- The value is `undefined` until the component is mounted. Access it in `$effect` or event handlers.

## Gotchas

-   **Timing:** Bindings update reactively. Svelte creates event listeners (e.g., `oninput` for `bind:value`) that update the bound variable. If you also have an explicit `oninput` handler, it fires *before* the binding updates the variable.
-   **Readonly Bindings:** Some bindings like `clientWidth` or `naturalWidth` are readonly. Assigning to the bound variable will have no effect on the element. For function bindings with readonly properties, the `get` part of the pair should be `null`: `bind:clientWidth={null, mySetter}`.
-   **Form Resets:** For inputs within a `<form>`, `bind:value` (with `defaultValue`) and `bind:checked` (with `defaultChecked`) will correctly reflect values after a form reset.
-   **`bind:group` Scope:** Only works if the grouped inputs are within the same Svelte component.

### LLM Guidance

*   **Two-Way Sync:** Use `bind:property={variable}` when a variable needs to reflect and be updated by an element's property (e.g., form inputs).
*   **Shorthand:** Prefer `bind:value` over `bind:value={value}` when variable and property names match.
*   **Component Binding:**
    *   For `bind:propName={variable}` on a component, ensure the LLM also generates the child component with `propName` declared using `$bindable()`: `let { propName = $bindable() } = $props();`.
    *   Explain that if a `$bindable` prop has a fallback value, the parent *must* provide a non-`undefined` value when binding, or a runtime error occurs.
*   **Function Bindings:**
    *   Introduce for scenarios requiring input transformation, validation, or when the internal state representation differs from the input's value type.
    *   Syntax: `bind:value={ () => scriptVar, (elementVal) => scriptVar = transform(elementVal) }`.
    *   For readonly bindings (like dimensions), the getter is `null`: `bind:clientWidth={null, (val) => clientWidth = val}`.
*   **Specific Elements:**
    *   For `<input type="number">` or `type="range"`, `bind:value` automatically handles number coercion.
    *   For `<input type="file">`, use `bind:files`. To programmatically clear/set, use `new DataTransfer().files`.
    *   For `<select multiple>`, the bound variable should be an array.
*   **`bind:this`:**
    *   Use for direct DOM manipulation or calling component instance methods.
    *   Emphasize that the bound variable is `undefined` until mount; access should be within `$effect` or event handlers.
*   **Avoid for One-Way Data Flow:** If data only flows from script to element, a simple attribute binding (`value={variable}`) is sufficient and more performant than `bind:value`. `bind:` adds an event listener.
*   **Legacy Considerations:** In Svelte 4, any `export let` prop was implicitly bindable. In Svelte 5 (runes mode), `$bindable()` is explicit.
```

---

I've created 5 example files covering core concepts (file structure, runes overview), key runes (`$state`, `$derived`, `$effect`, `$props`), a common markup/template feature (event handling, snippets), and a common directive (`bind:`). These should provide a strong illustration of the desired format and content for the LLM rules. The remaining features would follow a similar structure.

Let me know if you'd like more examples or a different selection!