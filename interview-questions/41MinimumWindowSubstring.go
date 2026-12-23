package main /*
Leetcode question no 76 Minimum Window Substring
*/

func minWindow(s string, t string) string {

	if len(t) > len(s) || len(t) == 0 {
		return ""
	}
	need := make(map[byte]int)

	for i := 0; i < len(t); i++ {
		need[t[i]]++
	}

	window := make(map[byte]int)
	left := 0
	start := 0
	minLen := len(s) + 1

	formed := 0
	required := len(need)

	for right := 0; right < len(s); right++ {
		ch := s[right]
		window[ch]++

		if need[ch] > 0 && need[ch] == window[ch] {
			formed++
		}

		for required == formed {
			currLen := right - left + 1
			if currLen < minLen {
				minLen = currLen
				start = left
			}

			leftChar := s[left]
			window[leftChar]--
			if need[leftChar] > 0 && window[leftChar] < need[leftChar] {
				formed--
			}
			left++
		}
	}

	if minLen == len(s)+1 {
		return ""
	}

	return s[start : start+minLen]

}
