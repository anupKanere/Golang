package main

import "fmt"

type Person struct {
	Name    string
	Age     int
	Address string
}

func main() {
	basicLoops()
	rangeSliceAndStructs()
	rangeMap()
	rangeChannel()
	rangeString()
	switchExamples()
}

func basicLoops() {
	fmt.Println("=== 1. Classic C-style for loop ===")
	for i := 0; i < 5; i++ {
		fmt.Println("i =", i)
	}

	fmt.Println("\n=== 2. While-style for loop ===")
	i := 0
	for i < 5 {
		fmt.Println("i =", i)
		i++
	}

	fmt.Println("\n=== 3. Infinite loop with continue & break ===")
	j := 0
	for {
		j++
		if j == 2 {
			continue // skip 2
		}
		if j > 4 {
			break // exit loop
		}
		fmt.Println("j =", j)
	}

	fmt.Println("\n=== 4. Range over integer (Go 1.22+) ===")
	for n := range 5 {
		fmt.Println("n =", n)
	}

	fmt.Println("\n=== 5. Labeled break for nested loops ===")
outer:
	for x := range 3 {
		for y := range 3 {
			if x == 1 && y == 1 {
				fmt.Println("Breaking out of outer loop at x=1, y=1")
				break outer
			}
			fmt.Printf("x=%d, y=%d\n", x, y)
		}
	}
}

func rangeSliceAndStructs() {
	fmt.Println("\n=== 6. Range over a slice ===")
	nums := []int{10, 20, 30}

	// Index and value
	for idx, val := range nums {
		fmt.Println("Index -", idx, "Value*2 -", val*2)
	}

	// Value only
	for _, val := range nums {
		fmt.Println("Value -", val)
	}

	// Index only
	for idx := range nums {
		fmt.Println("Index -", idx)
	}

	fmt.Println("\n=== 7. Range over a slice of structs ===")
	testPerson := Person{
		Name:    "Prajakta",
		Age:     28,
		Address: "Japan",
	}
	fmt.Printf("Name: %s\nAge: %d\nAddress: %s\n", testPerson.Name, testPerson.Age, testPerson.Address)

	persons := []Person{
		{Name: "Anup", Age: 28, Address: "Japan"},
		{Name: "Arun", Age: 61, Address: "India"},
		{Name: "Akshay", Age: 31, Address: "India"},
	}
	persons = append(persons, testPerson)

	// Note: `person` is a copy of each element; mutating `person.Age` here would not modify `persons`.
	// To mutate elements in place, index into the slice: `persons[i].Age++`.
	for _, person := range persons {
		if person.Age >= 60 {
			fmt.Println("Person", person.Name, "is a Senior Citizen")
		} else {
			fmt.Println("Person", person.Name, "is Adult")
		}
	}
}

func rangeMap() {
	fmt.Println("\n=== 8. Range over a map (iteration order is randomized) ===")
	userMap := map[string]string{
		"name": "anup",
		"city": "pune",
		"age":  "28",
	}

	for key, val := range userMap {
		fmt.Println("key:", key, "val:", val)
		switch val {
		case "anup":
			fmt.Println("Name found!")
		case "28":
			fmt.Println("Age found!")
		}
	}
}

func rangeChannel() {
	fmt.Println("\n=== 9. Range over a channel ===")
	ch := make(chan int)

	go func() {
		for i := range 3 {
			ch <- i
		}
		close(ch) // Required so the range loop below knows when to stop
	}()

	for v := range ch {
		fmt.Println(v)
	}
}

func rangeString() {
	fmt.Println("\n=== 10. Range over a string (byte index + Unicode rune) ===")
	// Multi-byte characters (like "👋" or "é") take multiple bytes, so `i` jumps by >1.
	name := "Anup 👋!"

	for i, char := range name {
		fmt.Printf("Char at byte index %d is %c (Unicode: %U)\n", i, char, char)
	}
}

func switchExamples() {
	fmt.Println("\n=== 11. Switch case examples ===")

	// Tagged switch with multiple values per case and default
	day := "Saturday"
	switch day {
	case "Saturday", "Sunday":
		fmt.Println(day, "is a weekend")
	case "Monday":
		fmt.Println("Start of the work week")
	default:
		fmt.Println(day, "is a weekday")
	}

	// Tagless switch (cleaner alternative to long if / else if chains)
	score := 85
	switch {
	case score >= 90:
		fmt.Println("Grade: A")
	case score >= 75:
		fmt.Println("Grade: B")
	default:
		fmt.Println("Grade: C")
	}
}
