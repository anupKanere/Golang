package main

/*
Leetcode question no 14 longest common Prefix
Approach used in solution - vertical scanning of the chars in each string of array
Time Complexity = O(m * n)
Where:
- m = length of the first (or shortest) string.
- n = number of strings.
*/

func longestCommonPrefix(strs []string) string {

	if len(strs) == 0 {
		return ""
	}

	for i := 0; i < len(strs[0]); i++ {
		char := strs[0][i]

		for j := 1; j < len(strs); j++ {
			if i >= len(strs[j]) || strs[j][i] != char {
				return strs[0][:i]
			}
		}
	}
	return strs[0]
}
