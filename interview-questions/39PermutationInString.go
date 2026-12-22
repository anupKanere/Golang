package main

func checkInclusion(s1 string, s2 string) bool {
	if len(s1) > len(s2) {
		return false
	}

	s1Freq := [26]int{}
	windowFreq := [26]int{}

	for i := 0; i < len(s1); i++ {
		s1Freq[s1[i]-'a']++
		windowFreq[s2[i]-'a']++
	}

	if s1Freq == windowFreq {
		return true
	}

	for i := len(s1); i < len(s2); i++ {

		windowFreq[s2[i]-'a']++
		windowFreq[s2[i-len(s1)]-'a']--
		if s1Freq == windowFreq {
			return true
		}
	}

	return false

}
