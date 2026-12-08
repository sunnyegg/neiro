package main

import (
	"os"
	"strings"
	"testing"
)

// Every file with its own copy of the version must match VERSION; run
// `make version V=X.Y.Z` to change it.
func TestVersionIsTheSameEverywhere(t *testing.T) {
	want := appVersion()
	for file, copies := range map[string][]string{
		"build/config.yml":                    {"version: '" + want + "'"},
		"build/linux/nfpm/nfpm.yaml":          {"version: '" + want + "'"},
		"build/windows/info.json":             {`"file_version": "` + want, `"product_version": "` + want, `"FileVersion": "` + want, `"ProductVersion": "` + want},
		"build/windows/nsis/wails_tools.nsh":  {`INFO_PRODUCTVERSION "` + want + `"`},
		"build/windows/wails.exe.manifest":    {`version="` + want + `" processorArchitecture`},
		"build/windows/msix/app_manifest.xml": {`Version="` + want + `.0"`},
		"build/windows/msix/template.xml":     {`Version="` + want + `.0"`},
		"build/darwin/Info.plist":             {"<string>" + want + "</string>"},
		"build/darwin/Info.dev.plist":         {"<string>" + want + "</string>"},
		"frontend/package.json":               {`"version": "` + want + `"`},
	} {
		data, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		for _, expected := range copies {
			if !strings.Contains(string(data), expected) {
				t.Errorf("%s does not contain %q", file, expected)
			}
		}
	}
}
