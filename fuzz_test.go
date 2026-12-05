package main

import "testing"

// FuzzSessionExecute проверяет, что любой ввод — от пустой строки до мусора —
// не роняет парсер команд и виртуальную ФС. Запуск: go test -fuzz=FuzzSessionExecute.
func FuzzSessionExecute(f *testing.F) {
	seeds := []string{
		"", "ls", "pwd", "cd /station", "cd ..", "cd ../../../../..",
		"cat /station/brief.txt", "grep READY /station/events.log", "grep",
		"name кадет 🚀", "help", "?", "gadget", "clear", "arcade",
		"ls -la /home/analyst", "chmod 640 /srv/incident/config.yml",
	}
	for _, s := range seeds {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, line string) {
		s := NewSession()
		s.Execute(line)
	})
}
