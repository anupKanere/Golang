package main

func validAnagram(s1, s2 string) bool {

	if len(s1) != len(s2) {
		return false
	}

	charMap := make(map[rune]int)

	for _, char := range s1 {
		charMap[char]++
	}

	for _, char := range s2 {
		charMap[char]--
		if charMap[char] < 0 {
			return false
		}
	}

	for _, val := range charMap {
		if val != 0 {
			return false
		}
	}

	return true

}

func validAnagramOptimised(s1, s2 string) bool {
	if len(s1) != len(s2) {
		return false
	}

	var freq [26]int

	for i := 0; i < len(s1)-1; i++ {
		freq[s1[i]-'a']++
		freq[s2[i]-'a']--
	}

	for _, val := range freq {
		if val != 0 {
			return false
		}
	}

	return true
}
