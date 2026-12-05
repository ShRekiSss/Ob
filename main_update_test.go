package main

import (
	"crypto/sha256"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestFetchReleaseAndAssetSelection(t *testing.T) {
	const body = `{"tag_name":"v9.9.9","assets":[` +
		`{"name":"helios7.exe","browser_download_url":"https://github.com/u/r/releases/download/v9.9.9/helios7.exe"},` +
		`{"name":"SHA256SUMS.txt","browser_download_url":"https://github.com/u/r/releases/download/v9.9.9/SHA256SUMS.txt"},` +
		`{"name":"evil.exe","browser_download_url":"http://evil.example/helios7.exe"}]}`

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/latest" {
			t.Errorf("не тот путь: %s", r.URL.Path)
		}
		if got := r.Header.Get("Accept"); got != "application/vnd.github+json" {
			t.Errorf("Accept: %s", got)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(body))
	}))
	defer srv.Close()

	rel, err := fetchRelease(http.DefaultClient, srv.URL+"/latest")
	if err != nil {
		t.Fatal(err)
	}
	if rel.TagName != "v9.9.9" || len(rel.Assets) != 3 {
		t.Fatalf("релиз не разобран: %+v", rel)
	}
	if got := releaseAssetURL(rel, exeAsset); got != "https://github.com/u/r/releases/download/v9.9.9/helios7.exe" {
		t.Fatalf("exe: %q", got)
	}
	if got := releaseAssetURL(rel, checksumAsset); got == "" {
		t.Fatal("не найден SHA256SUMS.txt")
	}
	// Ссылка не с github.com по HTTPS не должна приниматься никогда.
	if got := releaseAssetURL(rel, "evil.exe"); got != "" {
		t.Fatalf("принята сторонняя ссылка: %q", got)
	}
	if got := releaseAssetURL(rel, "missing.exe"); got != "" {
		t.Fatalf("найден несуществующий ассет: %q", got)
	}
}

func TestChecksumVerification(t *testing.T) {
	payload := []byte("MZ-поддельный-но-похожий-на-exe")
	want := fmt.Sprintf("%x", sha256.Sum256(payload))

	sums := []byte("deadbeef  other.bin\n" + want + "  helios7.exe\n" +
		fmt.Sprintf("%x", sha256.Sum256([]byte("other"))) + " *helios7-linux-amd64\n" +
		"not-a-hash  broken\n")
	if got := checksumFor(sums, exeAsset); got != want {
		t.Fatalf("checksumFor: %q, ждали %q", got, want)
	}
	if got := checksumFor(sums, "helios7-linux-amd64"); got == "" {
		t.Fatal("не найдена сумма в формате «hash *file»")
	}
	if got := checksumFor(sums, "missing.exe"); got != "" {
		t.Fatalf("найдена лишняя сумма: %q", got)
	}
	if !verifySHA256(payload, want) {
		t.Fatal("своя сумма не прошла проверку")
	}
	if verifySHA256([]byte("другой файл"), want) {
		t.Fatal("чужой файл прошел проверку")
	}
	if verifySHA256(payload, "xyz") || verifySHA256(payload, "1234") {
		t.Fatal("некорректная сумма прошла проверку")
	}
}

func TestFetchReleaseRejectsServerError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "boom", http.StatusInternalServerError)
	}))
	defer srv.Close()
	if _, err := fetchRelease(http.DefaultClient, srv.URL); err == nil {
		t.Fatal("ошибка сервера проигнорирована")
	}
}
