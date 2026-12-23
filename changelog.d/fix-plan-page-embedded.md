### Fixed

- **The plan page's tabs work inside the chat.** Opened in a viewer that embeds the page in a frame, such as the
  Claude app, a tap on the bottom bar failed with "A history state object with URL … cannot be created" and the page
  never changed; in the wide layout, a section link loaded the viewer into the frame. Both now go to their page or
  section, and Back returns.
