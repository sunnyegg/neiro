//go:build linux && cgo && !gtk3 && !android && !server && !purego

package main

/*
#cgo pkg-config: gtk4
#cgo CFLAGS: -Wno-deprecated-declarations
#include <gtk/gtk.h>

// GTK paints its own background behind the page, so a frameless window keeps square
// corners however transparent the page is. Wails (GTK4) leaves this to CSS and offers
// no way to set it, hence this one rule for the whole application.
static void neiroClearWindowBackground(void) {
	GdkDisplay *display = gdk_display_get_default();
	if (display == NULL) return;
	GtkCssProvider *provider = gtk_css_provider_new();
	gtk_css_provider_load_from_data(provider, "window, window.background { background: transparent; }", -1);
	gtk_style_context_add_provider_for_display(display, GTK_STYLE_PROVIDER(provider), GTK_STYLE_PROVIDER_PRIORITY_USER);
	g_object_unref(provider);
}
*/
import "C"

import "github.com/wailsapp/wails/v3/pkg/application"

func clearWindowBackground() {
	application.InvokeAsync(func() { C.neiroClearWindowBackground() })
}
