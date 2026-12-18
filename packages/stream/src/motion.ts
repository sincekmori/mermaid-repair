// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// A drawing whose parts move into place from where the drawing before it had
// them: a diagram is drawn anew with every line added to it, and its boxes
// would jump about otherwise. Mermaid names the parts of a drawing
// (`data-id`), so a part can be followed from one drawing to the next. The
// motion is written into the SVG itself (SMIL), which plays it as a picture:
// nothing of it runs in the page.

/** How long the parts of a drawing take to their new places, in ms. */
const MOTION_MS = 350;
/**
 * After how long a drawing has taken the place of the one before it, in ms:
 * when the parts that are new are there, with a moment to spare, since a
 * picture plays from when it is loaded.
 */
const PLAYED_MS = 500;
/** The way the parts go: fast at first, then coming to rest. */
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

/** How long the parts that are new take to be there, in ms: they come last. */
const APPEAR_MS = PLAYED_MS - 80;

const SVG = "http://www.w3.org/2000/svg";

/** What says where a shape is, and how large. */
const PLACE: Record<string, readonly string[] | undefined> = {
	rect: ["x", "y", "width", "height"],
	image: ["x", "y", "width", "height"],
	circle: ["cx", "cy", "r"],
	ellipse: ["cx", "cy", "rx", "ry"],
	line: ["x1", "y1", "x2", "y2"],
	text: ["x", "y"],
	tspan: ["x", "y"],
	polygon: ["points"],
	polyline: ["points"],
	path: ["d"],
};
const SHAPES = Object.keys(PLACE).join(",");

const TRANSLATE = /^translate\((?<x>-?[\d.]+),\s*(?<y>-?[\d.]+)\)$/u;

/** The motion along the curve of `EASING`, in SMIL's words. */
const EASED = {
	dur: `${MOTION_MS}ms`,
	calcMode: "spline",
	keyTimes: "0;1",
	keySplines: EASING.slice("cubic-bezier(".length, -1).replaceAll(",", ""),
};

/** The root of an SVG. Throws for a text that is none. */
function parsed(svg: string): Element {
	const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
	if (
		root.namespaceURI !== SVG ||
		root.localName !== "svg" ||
		root.querySelector("parsererror") !== null
	) {
		throw new SyntaxError("not an SVG");
	}
	return root;
}

/** Whether a named element is moved as one: a shape, or a group of shapes with no named group inside. */
function isWhole(element: Element): boolean {
	return element.querySelector("g[data-id]") === null;
}

/** The parts of a drawing that are moved as one, by their names. */
function partsOf(root: Element): Map<string, Element> {
	const found = new Map<string, Element>();
	const seen = new Map<string, number>();
	for (const element of root.querySelectorAll<SVGElement>("[data-id]")) {
		const around = element.parentElement?.closest("[data-id]");
		// Not a group of parts, and not a shape of a part.
		if (isWhole(element) && !(around && isWhole(around))) {
			const kind = element.getAttribute("class")?.split(" ")[0] ?? "";
			const name = `${element.tagName} ${kind} ${element.dataset.id}`;
			// Two messages between the same two, say: told apart by their order.
			const nth = seen.get(name) ?? 0;
			seen.set(name, nth + 1);
			found.set(`${name} ${nth}`, element);
		}
	}
	return found;
}

function shapesOf(part: Element): Element[] {
	return part.matches(SHAPES) ? [part] : [...part.querySelectorAll(SHAPES)];
}

/** A value without its numbers: the commands of a path, how many points. */
function formOf(value: string): string {
	return value.replaceAll(/-?[\d.]+(?:e-?\d+)?/gu, "0");
}

function animate(element: Element, name: string, attributes: Record<string, string>): void {
	const animation = element.ownerDocument.createElementNS(SVG, name);
	for (const [attribute, value] of Object.entries(attributes)) {
		animation.setAttribute(attribute, value);
	}
	element.append(animation);
}

/** A part that was not there, or not in this form: it comes up once the others are nearly in place. */
function appear(part: Element): void {
	animate(part, "animate", {
		attributeName: "opacity",
		values: `0;0;${part.getAttribute("opacity") ?? "1"}`,
		keyTimes: "0;0.5;1",
		dur: `${APPEAR_MS}ms`,
	});
}

/** The changes that take a part from where it was to where it is: none of them where it cannot be said how. */
function movesOf(before: Element, after: Element): (() => void)[] | undefined {
	const [was, is] = [before.getAttribute("transform"), after.getAttribute("transform")];
	if ((was === null) !== (is === null)) {
		return undefined;
	}
	const changes: (() => void)[] = [];
	if (was !== null && is !== null && was !== is) {
		const [from, to] = [TRANSLATE.exec(was)?.groups, TRANSLATE.exec(is)?.groups];
		if (!from || !to) {
			return undefined;
		}
		changes.push(() => {
			animate(after, "animateTransform", {
				...EASED,
				attributeName: "transform",
				type: "translate",
				values: `${from.x} ${from.y};${to.x} ${to.y}`,
			});
		});
	}
	const [old, now] = [shapesOf(before), shapesOf(after)];
	if (old.length !== now.length) {
		return undefined;
	}
	for (const [index, shape] of now.entries()) {
		const earlier = old[index];
		if (earlier?.tagName !== shape.tagName) {
			return undefined;
		}
		for (const attribute of PLACE[shape.tagName] ?? []) {
			const [from, to] = [earlier.getAttribute(attribute), shape.getAttribute(attribute)];
			if (from !== to) {
				// One turns into the other little by little only where they are of one form.
				if (from === null || to === null || formOf(from) !== formOf(to)) {
					return undefined;
				}
				changes.push(() => {
					animate(shape, "animate", {
						...EASED,
						attributeName: attribute,
						values: `${from};${to}`,
					});
				});
			}
		}
	}
	return changes;
}

function moved(from: string, to: string): string {
	const [before, after] = [parsed(from), parsed(to)];
	const earlier = partsOf(before);
	const changes: (() => void)[] = [];
	for (const [name, part] of partsOf(after)) {
		const was = earlier.get(name);
		const moves = was === undefined ? undefined : movesOf(was, part);
		changes.push(
			...(moves ?? [
				(): void => {
					appear(part);
				},
			]),
		);
	}
	const [was, is] = [before.getAttribute("viewBox"), after.getAttribute("viewBox")];
	if (was !== null && is !== null && was !== is) {
		changes.push(() => {
			animate(after, "animate", { ...EASED, attributeName: "viewBox", values: `${was};${is}` });
		});
	}
	if (changes.length === 0) {
		return to;
	}
	for (const change of changes) {
		change();
	}
	return new XMLSerializer().serializeToString(after);
}

/**
 * The SVG `to`, its parts moving into place from where the SVG `from` had
 * them, and the whole growing from the size of that one. Where that cannot
 * be written into it, `to` as it is: the motion is not worth the drawing.
 * It needs the DOM of a browser.
 */
function moving(from: string, to: string): string {
	try {
		return moved(from, to);
	} catch {
		return to;
	}
}

export { EASING, MOTION_MS, moving, PLAYED_MS };
