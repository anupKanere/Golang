package main

/*
Leetcode question no 1392. Longest happy prefix
*/

func longestPrefix(s string) string {

	lps := make([]int, len(s))
	i := 1
	length := 0

	for i < len(s) {
		if s[i] == s[length] {
			length++
			lps[i] = length
			i++
		} else {
			if length != 0 {
				length = lps[length-1]
			} else {
				lps[i] = 0
				i++
			}
		}
	}
	return s[:lps[len(lps)-1]]
}
