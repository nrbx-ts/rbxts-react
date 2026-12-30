/**
 * `react-roblox` host configuration — the bridge between React's reconciler and
 * the Roblox instance model.
 *
 * Every React renderer needs a host config that tells the reconciler how to:
 *
 * - **Create** host instances (`createInstance` → `Instance.new(...)`)
 * - **Mutate** the tree (`appendChild`, `removeChild`, etc.)
 * - **Read/set** properties (`finalizeInitialChildren`, `commitUpdate`)
 * - **Schedule** work (`scheduleTimeout`, `cancelTimeout`)
 *
 * This is the equivalent of `ReactDOMHostConfig.js` (browser) and
 * `ReactNativeHostConfig.js`, specialised for Roblox.
 *
 * @see https://github.com/facebook/react/blob/main/packages/react-dom/src/client/ReactDOMHostConfig.js
 * @see https://github.com/facebook/react/blob/main/packages/react-native-renderer/src/ReactNativeHostConfig.js
 *
 * @module ReactRobloxHostConfig
 */

import { getTextOptions } from '@nrbx/react';
import * as ReactGlobals from '@nrbx/react-globals';
import { console } from '@nrbx/react-shared';
import type * as ReactRobloxComponentTreeModule from './ReactRobloxComponentTree';
import type * as ReactRobloxComponentModule from './ReactRobloxComponent';

/** Callback type for `setTimeout`. */
type TimeoutCallback = () => void;

// ComponentTree/Component participate in a require cycle through the reconciler,
// so load them lazily on first use.
let ComponentTreeCached: typeof ReactRobloxComponentTreeModule | undefined;
let ComponentModuleCached: typeof ReactRobloxComponentModule | undefined;

function requireSibling(moduleName: string): unknown {
	const parent = (script as ModuleScript).Parent;
	if (parent === undefined) {
		error('Expected module parent to exist.');
	}
	const child = parent.FindFirstChild(moduleName);
	if (child === undefined || !child.IsA('ModuleScript')) {
		error(`Expected sibling module '${moduleName}' to exist.`);
	}
	const moduleScript = child as ModuleScript;
	const runtime = (_G as unknown as Record<string, unknown>)[script as unknown as string];
	if (runtime === undefined) {
		error('Expected roblox-ts runtime library in _G.');
	}
	(_G as unknown as Record<string, unknown>)[moduleScript as unknown as string] = runtime;
	return require(moduleScript);
}

function getComponentTree(): typeof ReactRobloxComponentTreeModule {
	if (ComponentTreeCached === undefined) {
		ComponentTreeCached = requireSibling('ReactRobloxComponentTree') as typeof ReactRobloxComponentTreeModule;
	}
	return ComponentTreeCached;
}

function getReactRobloxComponent(): typeof ReactRobloxComponentModule.ReactRobloxComponent {
	if (ComponentModuleCached === undefined) {
		ComponentModuleCached = requireSibling('ReactRobloxComponent') as typeof ReactRobloxComponentModule;
	}
	return ComponentModuleCached.ReactRobloxComponent;
}

const CollectionService = game.GetService('CollectionService');

const timeoutThreads = new Map<number, thread>();
let nextTimeoutId = 0;

function scheduleTimer(callback: TimeoutCallback, ms: number): number {
	const id = nextTimeoutId++;
	const thread = task.delay(ms / 1000, () => {
		timeoutThreads.delete(id);
		callback();
	});
	timeoutThreads.set(id, thread);
	return id;
}

function cancelTimer(id: number): void {
	const thread = timeoutThreads.get(id);
	if (thread !== undefined) {
		timeoutThreads.delete(id);
		task.cancel(thread);
	}
}

// Unimplemented helper

const UNIMPLEMENTED_PREFIX = '!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!';

function unimplemented(message: string): void {
	print(UNIMPLEMENTED_PREFIX);
	print(UNIMPLEMENTED_PREFIX);
	print(`UNIMPLEMENTED ERROR: ${message}`);
	throw `FIXME (roblox): ${message} is unimplemented`;
}

// React feature flags (from Shared)

const _enableCreateEventHandleAPI = false;

// Fiber → Instance cache maintenance

/**
 * Recursively uncache all fiber nodes under a given instance.
 * Uses `GetDescendants()` to walk the Roblox tree.
 */
function recursivelyUncacheFiberNode(node: Instance): void {
	// Guard against non-instance values (Luau type quirk)
	if (typeIs(node, 'Instance')) {
		getComponentTree().uncacheFiberNode(node);

		for (const child of node.GetDescendants()) {
			getComponentTree().uncacheFiberNode(child);
		}
	}
}

//  HOST CONFIG API
//
//  Every function below implements a required interface of the React
//  reconciler's host config.  See ReactFiberHostConfig for the full
//  contract.

//  Context

/**
 * Returns the host context for the root container.
 * In Roblox we simply return the container's ClassName.
 */
function getRootHostContext(rootContainerInstance: Instance): string {
	return rootContainerInstance.ClassName;
}

/**
 * Returns the host context for a child element.
 * In Roblox we pass through the parent context.
 */
function getChildHostContext(parentHostContext: string, _type: string, _rootContainerInstance: Instance): string {
	return parentHostContext;
}

/**
 * Returns the public-facing instance for a given internal instance.
 * In Roblox this is just the instance itself.
 */
function getPublicInstance(instance: Instance): Instance {
	return instance;
}

//  Preparation (before commit)

function prepareForCommit(_containerInfo: Instance): undefined {
	return undefined;
}

function beforeActiveInstanceBlur(): void {
	// Not applicable in Roblox
}

function afterActiveInstanceBlur(): void {
	// Not applicable in Roblox
}

function resetAfterCommit(_containerInfo: Instance): void {
	// Not applicable in Roblox
}

//  Instance creation

interface InternalInstanceHandle {
	key?: string;
	type?: unknown;
	return_?: InternalInstanceHandle;
}

/**
 * Creates a new Roblox instance for a React host element.
 *
 * Sets the instance's Name to the fiber key (for debugging in Studio)
 * and precaches the fiber ↔ instance mapping.
 */
function createInstance(
	type_: string,
	props: Record<string, unknown>,
	_rootContainerInstance: Instance,
	_hostContext: string,
	internalInstanceHandle: InternalInstanceHandle
): Instance {
	const domElement = new Instance(type_ as keyof CreatableInstances);

	// Name the instance after the fiber key for Studio readability
	if (internalInstanceHandle.key) {
		domElement.Name = internalInstanceHandle.key;
	} else {
		let currentHandle = internalInstanceHandle.return_;
		while (currentHandle) {
			if (currentHandle.key) {
				domElement.Name = currentHandle.key;
				break;
			}
			currentHandle = currentHandle.return_;
		}
	}

	const ComponentTree = getComponentTree();
	ComponentTree.precacheFiberNode(internalInstanceHandle as never, domElement);
	ComponentTree.updateFiberProps(domElement, props);

	return domElement;
}

/**
 * Sets the parent of a child instance.
 */
function appendInitialChild(parentInstance: Instance, child: Instance): void {
	child.Parent = parentInstance;
}

/**
 * Applies initial properties to a newly created instance.
 * Returns `false` — Roblox doesn't have autoFocus.
 */
function finalizeInitialChildren(
	domElement: Instance,
	type_: string,
	props: Record<string, unknown>,
	rootContainerInstance: Instance,
	_hostContext: string
): boolean {
	getReactRobloxComponent().setInitialProperties(domElement, type_, props, rootContainerInstance);
	return false;
}

//  Update preparation

/**
 * Diffs old and new props, returning an update payload for `commitUpdate`.
 */
function prepareUpdate(
	domElement: Instance,
	type_: string,
	oldProps: Record<string, unknown>,
	newProps: Record<string, unknown>,
	rootContainerInstance: Instance,
	_hostContext: string
): unknown[] | undefined {
	return getReactRobloxComponent().diffProperties(
		domElement,
		type_,
		oldProps,
		newProps,
		rootContainerInstance
	);
}

/**
 * Returns `false` — Roblox doesn't have `textContent`.
 */
function shouldSetTextContent(_type: string, _props: Record<string, unknown>): boolean {
	return false;
}

/**
 * Creates a transparent `TextLabel` for a HostText fiber. Roblox has no
 * standalone text nodes, so text instances are materialised as GUI instances.
 */
function createTextInstance(
	text: string,
	_rootContainerInstance: Instance,
	_hostContext: string,
	internalInstanceHandle: InternalInstanceHandle
): Instance {
	const textInstance = new Instance('TextLabel');
	textInstance.Text = text;
	textInstance.BackgroundTransparency = 1;
	textInstance.BorderSizePixel = 0;

	const parentType = internalInstanceHandle.return_?.type;
	const options = getTextOptions(typeIs(parentType, 'string') ? parentType : 'Frame');
	textInstance.Font = options.font;
	textInstance.TextSize = options.textSize;
	textInstance.TextColor3 = options.textColor;
	textInstance.TextXAlignment = options.textXAlignment;
	textInstance.TextYAlignment = options.textYAlignment;
	textInstance.TextWrapped = options.textWrapped;
	if (options.autoSize) {
		textInstance.AutomaticSize = Enum.AutomaticSize.XY;
	}

	if (internalInstanceHandle.key) {
		textInstance.Name = internalInstanceHandle.key;
	} else {
		let currentHandle = internalInstanceHandle.return_;
		while (currentHandle) {
			if (currentHandle.key) {
				textInstance.Name = currentHandle.key;
				break;
			}
			currentHandle = currentHandle.return_;
		}
	}

	const ComponentTree = getComponentTree();
	ComponentTree.precacheFiberNode(internalInstanceHandle as never, textInstance);
	ComponentTree.updateFiberProps(textInstance, { Text: text });

	return textInstance;
}

//  Timeout scheduling

function scheduleTimeout(callback: TimeoutCallback, delay: number): number {
	return scheduleTimer(callback, delay);
}

function cancelTimeout(id: number): void {
	cancelTimer(id);
}

const NO_TIMEOUT = -1;

//  Mutation — Tree operations

/**
 * Dev-only check that warns if tags are applied to orphaned instances.
 */
function checkTags(instance: Instance): void {
	if (!typeIs(instance, 'Instance')) {
		console.warn('Could not check tags on non-instance.');
		return;
	}
	if (!instance.IsDescendantOf(game)) {
		if (CollectionService.GetTags(instance).size() > 0) {
			console.warn(
				`Tags applied to orphaned ${instance.ClassName} "${instance.Name}" cannot be accessed via ` +
					"CollectionService:GetTagged. If you're relying on tag behavior in a unit test, " +
					'consider mounting your test root into the DataModel.'
			);
		}
	}
}

function appendChild(parentInstance: Instance, child: Instance): void {
	child.Parent = parentInstance;
	if (ReactGlobals.__DEV__) {
		checkTags(child);
	}
}

function appendChildToContainer(container: Instance, child: Instance): void {
	appendChild(container, child);
}

function insertBefore(parentInstance: Instance, child: Instance, _beforeChild: Instance): void {
	child.Parent = parentInstance;
	if (ReactGlobals.__DEV__) {
		checkTags(child);
	}
}

function insertInContainerBefore(container: Instance, child: Instance, beforeChild: Instance): void {
	insertBefore(container, child, beforeChild);
}

function removeChild(_parentInstance: Instance, child: Instance): void {
	if (!typeIs(child, 'Instance')) {
		return;
	}
	recursivelyUncacheFiberNode(child);
	getReactRobloxComponent().cleanupHostComponent(child);
	child.Parent = undefined;
	child.Destroy();
}

function removeChildFromContainer(container: Instance, child: Instance): void {
	removeChild(container, child);
}

//  Suspense (unimplemented)

function clearSuspenseBoundary(_parentInstance: Instance, _suspenseInstance: unknown): void {
	unimplemented('clearSuspenseBoundary');
}

function clearSuspenseBoundaryFromContainer(_container: Instance, _suspenseInstance: unknown): void {
	unimplemented('clearSuspenseBoundaryFromContainer');
}

//  Visibility toggling (unimplemented)

function hideInstance(_instance: Instance): void {
	unimplemented('hideInstance');
}

function hideTextInstance(textInstance: Instance): void {
	(textInstance as TextLabel).Visible = false;
}

function unhideInstance(_instance: Instance, _props: Record<string, unknown>): void {
	unimplemented('unhideInstance');
}

function unhideTextInstance(textInstance: Instance, text: string): void {
	const label = textInstance as TextLabel;
	label.Text = text;
	label.Visible = true;
}

//  Container clearing

function clearContainer(container: Instance): void {
	for (const child of container.GetChildren()) {
		removeChild(container, child);
	}
}

function preparePortalMount(_containerInfo: Instance): void {
	// Not applicable in Roblox (no document event system to initialise)
}

function resetTextContent(_instance: Instance): void {
	// Not applicable in Roblox (text is rendered as TextLabel children)
}

function commitTextUpdate(textInstance: Instance, _oldText: string, newText: string): void {
	(textInstance as TextLabel).Text = newText;
	getComponentTree().updateFiberProps(textInstance, { Text: newText });
}

//  Commit-phase mutation

function commitMount(
	_domElement: Instance,
	_type: string,
	_newProps: Record<string, unknown>,
	_internalInstanceHandle: object
): void {
	// Not applicable in Roblox (no autoFocus equivalent)
}

function commitUpdate(
	domElement: Instance,
	updatePayload: unknown[],
	_type_: string,
	oldProps: Record<string, unknown>,
	newProps: Record<string, unknown>,
	_internalInstanceHandle: object
): void {
	// Update the props handle so we know which props are the current ones
	getComponentTree().updateFiberProps(domElement, newProps);
	// Apply the diff to the Roblox instance
	getReactRobloxComponent().updateProperties(domElement, updatePayload as never, oldProps);
}

//  Detached fiber cleanup (Roblox addition)

/**
 * Recursively detaches fibers from an instance tree before it's destroyed.
 * This is a Roblox-specific memory safety measure.
 */
function detachDeletedInstance(node: Instance): void {
	recursivelyUncacheFiberNode(node);

	if (typeIs(node, 'Instance')) {
		for (const child of node.GetDescendants()) {
			recursivelyUncacheFiberNode(child);
		}
	}
}

//  EXPORTS — everything the reconciler expects from a host config

// The reconciler checks for `supportsMutation` to decide codepaths.
const supportsMutation = true;

// We are the primary (and only) renderer.
const isPrimaryRenderer = true;

// When true, `act()` will warn if no wrapping `act()` call is active.
const warnsIfNotActing = true;

// Note: In the Lua source, `Object.assign(exports, require(Packages.Shared).ReactFiberHostConfig.WithNoPersistence)`
// is called to merge all the default no-persistence implementations. We inline
// the relevant defaults here.

export {
	// Context
	getRootHostContext,
	getChildHostContext,
	getPublicInstance,
	// Preparation
	prepareForCommit,
	beforeActiveInstanceBlur,
	afterActiveInstanceBlur,
	resetAfterCommit,
	// Instance creation
	createInstance,
	appendInitialChild,
	finalizeInitialChildren,
	// Updates
	prepareUpdate,
	shouldSetTextContent,
	createTextInstance,
	scheduleTimeout,
	cancelTimeout,
	NO_TIMEOUT as noTimeout,
	// Mutation
	supportsMutation,
	isPrimaryRenderer,
	warnsIfNotActing,
	commitMount,
	commitUpdate,
	appendChild,
	appendChildToContainer,
	insertBefore,
	insertInContainerBefore,
	removeChild,
	removeChildFromContainer,
	clearSuspenseBoundary,
	clearSuspenseBoundaryFromContainer,
	hideInstance,
	hideTextInstance,
	unhideInstance,
	unhideTextInstance,
	clearContainer,
	preparePortalMount,
	resetTextContent,
	commitTextUpdate,
	// Roblox additions
	detachDeletedInstance,
};
