package api

import (
	"slices"
	"strings"
	"unicode"
)

// Languages told apart by their script alone. Han is not here: it is shared with
// Japanese, so it only counts when nothing else does.
var scripts = []struct {
	language string
	tables   []*unicode.RangeTable
}{
	{"ko", []*unicode.RangeTable{unicode.Hangul}},
	{"ja", []*unicode.RangeTable{unicode.Hiragana, unicode.Katakana}},
	{"th", []*unicode.RangeTable{unicode.Thai}},
	{"ru", []*unicode.RangeTable{unicode.Cyrillic}},
	{"ar", []*unicode.RangeTable{unicode.Arabic}},
	{"hi", []*unicode.RangeTable{unicode.Devanagari}},
}

// Subtitle languages that are not written in Latin letters.
var nonLatin = []string{
	"am", "ar", "be", "bg", "bn", "el", "fa", "gu", "he", "hi", "hy", "iw", "ja", "ka", "kk", "km", "kn",
	"ko", "lo", "mk", "ml", "mr", "my", "ne", "pa", "ru", "si", "sr", "ta", "te", "th", "uk", "ur", "zh",
}

// A description may quote a few foreign characters (a kaomoji, a label's name);
// this many mean it is really written in that script.
const minDescriptionLetters = 10

func baseLanguage(code string) string {
	base, _, _ := strings.Cut(code, "-")
	return base
}

func countIn(text string, tables ...*unicode.RangeTable) int {
	count := 0
	for _, r := range text {
		if unicode.In(r, tables...) {
			count++
		}
	}
	return count
}

// scriptLanguage guesses the language from the writing in a video's title and
// channel name, then in its description. It returns "" for Latin letters.
func scriptLanguage(headline, description string) string {
	for _, script := range scripts {
		if countIn(headline, script.tables...) > 0 {
			return script.language
		}
	}
	for _, script := range scripts {
		if countIn(description, script.tables...) >= minDescriptionLetters {
			return script.language
		}
	}
	if countIn(headline, unicode.Han) > 0 || countIn(description, unicode.Han) >= minDescriptionLetters {
		return "zh"
	}
	return ""
}

// sungLanguage picks the language of a song among its subtitles. YouTube often
// names none for a video, and then every translation looks like the original.
// It returns "" when there is nothing to go by.
func sungLanguage(named, headline, description string, subtitles []string) string {
	if named != "" {
		return baseLanguage(named)
	}
	if language := scriptLanguage(headline, description); language != "" {
		return language
	}
	// Latin letters: translations into other scripts are ruled out, and English
	// is the usual translation. One language left over is the original; with
	// several they are all translations.
	var others []string
	for _, code := range subtitles {
		base := baseLanguage(code)
		if base != "en" && !slices.Contains(nonLatin, base) && !slices.Contains(others, base) {
			others = append(others, base)
		}
	}
	if len(others) == 1 {
		return others[0]
	}
	return ""
}
