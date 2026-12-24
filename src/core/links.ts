/** A plain click on a link of this page. Anything else, such as "open in a new tab", is for the browser. */
export const ordinary = (event: MouseEvent, link: HTMLAnchorElement): boolean =>
  !(
    event.defaultPrevented ||
    event.button ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.metaKey ||
    link.hasAttribute('download') ||
    // Text that is being edited.
    link.isContentEditable
  ) && /^(_self)?$/i.test(link.target);
