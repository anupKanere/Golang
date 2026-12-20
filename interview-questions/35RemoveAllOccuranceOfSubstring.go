package main

func removeOccurrences(s string, part string) string {

	builder := make([]byte, 0, len(s))

	for i := 0; i < len(s); i++ {
		builder = append(builder, s[i])

		if len(builder) >= len(part) {

			matchFound := true
			for j := 0; j < len(part); j++ {
				if builder[len(builder)-len(part)+j] != part[j] {
					matchFound = false
					break
				}
			}

			if matchFound {
				builder = builder[:len(builder)-len(part)]
			}
		}
	}

	return string(builder)
}
