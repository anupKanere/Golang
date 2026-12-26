package main

import (
	"fmt"
)

func main() {
	// LinkedList
	values1 := []int{1, 3, 5, 7, 9}
	values2 := []int{2, 4, 6, 8, 10}
	head1 := createLinkedList(values1)
	head2 := createLinkedList(values2)
	display(head1)
	display(head2)
	// reverseList := reverse(head1)
	// display(reverseList)
	mergedList := mergeSortedList(head1, head2)
	display(mergedList)

	fmt.Println("------------------------------------------------------------------")

	// 02 Two sun
	nums := []int{1, 2, 3, 4, 5, 6, 7, 8, 9, 1}
	target := 9
	res := twoSum(nums, target)
	fmt.Printf("Indexes for result %d is %v \n", target, res)

	fmt.Println("------------------------------------------------------------------")

	// 03 contains Duplicate
	fmt.Printf("Array has duplicate value = %t \n", containsDuplicate(nums))

	fmt.Println("------------------------------------------------------------------")

	// 04 product of array except self
	arr := []int{1, 2, 3, 4}
	fmt.Printf("Product of Array Excep Self is \n %v \n", productExceptSelf(arr))

	fmt.Println("------------------------------------------------------------------")
	// 05 Max Sub array
	maxSubarr := []int{-2, 1, -3, 4, -1, 2, 1, -5, 4}
	fmt.Println("Max sub array = ", maxSubArr(maxSubarr))

	fmt.Println("------------------------------------------------------------------")
	// 06 Move Zeroes
	zerosArr := []int{1, 2, 0, 5, 0, 7, 6, 0}
	fmt.Println("Move zeros = ", moveZeros(zerosArr))

	fmt.Println("------------------------------------------------------------------")
	// 07 Rotate Array
	rotateArr := []int{1, 2, 3, 4, 5, 6, 7, 8, 9}
	k := 3
	fmt.Println("Rotated Array := ", rotateArray(rotateArr, k))

	fmt.Println("------------------------------------------------------------------")
	// 08 Longest Substring Without Repeating Characters
	str := "pwwkew"
	fmt.Println("Length of longest Substring : ", lengthOfLongestSubstring(str))
	fmt.Println("Longest Substring : ", LongestSubstring(str))

	fmt.Println("------------------------------------------------------------------")
	// 09 Valid Anagram
	fmt.Println("Is valid Anagram : ", validAnagram("listen", "iselnt"))

	fmt.Println("------------------------------------------------------------------")
	//10 Group Anagrams
	words := []string{"eat", "tea", "tan", "ate", "nat", "bat"}
	fmt.Println("Group Anagrams : ", groupAnagrams(words))

	fmt.Println("------------------------------------------------------------------")
	// 11 TopKFrequentElements
	topNums := []int{1, 1, 1, 2, 2, 2, 2, 3, 4, 9, 6, 5, 5, 5, 5, 5, 5, 5}
	fmt.Println("Top k elements : ", TopKFrequentElements(topNums, 3))

	fmt.Println("------------------------------------------------------------------")
	// 12 Happy Number
	fmt.Println("Is Happy number : ", isHappyNumber(100))

	fmt.Println("------------------------------------------------------------------")
	// 13 Isomorphic Strings
	fmt.Println(isIsomorphic("egg", "add"))     // true
	fmt.Println(isIsomorphic("foo", "bar"))     // false
	fmt.Println(isIsomorphic("paper", "title")) // true
	fmt.Println(isIsomorphic("ab", "aa"))       // false

	fmt.Println("------------------------------------------------------------------")
	// 14 Intersection of Two Arrays
	fmt.Println(intersectionOfTwoArrays([]int{1, 2, 2, 1}, []int{2, 2}))
	fmt.Println(intersectionOfTwoArrays([]int{4, 9, 5}, []int{9, 4, 9, 8, 4}))
	fmt.Println("------------------------------------------------------------------")

	// 15 Basic Binary Seach
	fmt.Println("------------------------------------------------------------------")
	targetSearch := 9
	searchArr := []int{1, 2, 3, 4, 5, 6, 7, 8, 9}
	fmt.Println("Basic Binary Search : \n Number ", targetSearch, "is available at index ", basicBinarySearch(searchArr, targetSearch))
	fmt.Println("------------------------------------------------------------------")

	// 16 Search in Rotated Sorted Array
	numsCheck := []int{4, 5, 6, 7, 0, 1, 2}
	targetS := 10
	fmt.Println("Target is Available at index : ", seachInRotatedArray(numsCheck, targetS))

	fmt.Println("------------------------------------------------------------------")

	// 17 Find Minimum in Rotated Sorted Array
	fmt.Println("Min in sorted arr : ", FindMin(numsCheck))

	fmt.Println("------------------------------------------------------------------")

	// 18 Valid Palindrome
	palindomeStr := "ABCDDCBA"
	fmt.Println("Valid Palindrome : ", ispalindrome(palindomeStr))

	fmt.Println("------------------------------------------------------------------")

	// 19 Merge Sorted Array
	num1 := []int{2, 4, 6, 8}
	num2 := []int{1, 3, 5, 7, 9}
	fmt.Println("Merge Sorted Array : ", mergeSortedArr(num1, num2))

	fmt.Println("------------------------------------------------------------------")

	// 20 Remove Duplicates from Sorted Array
	sortedArr := []int{0, 1, 1, 2, 2, 2, 3, 4, 5, 6, 6, 7, 8, 9}
	fmt.Println("Array After removing duplicates : ", removeDuplicate(sortedArr))

	fmt.Println("------------------------------------------------------------------")

	// 21 Valid Parentheses
	fmt.Println("Valid Parentheses")
	fmt.Println("() -", validParentheses("()"))         // true
	fmt.Println("()[]{} -", validParentheses("()[]{}")) // true
	fmt.Println("(] -", validParentheses("(]"))         // false
	fmt.Println("([)] -", validParentheses("([)]"))     // false
	fmt.Println("{[]} -", validParentheses("{[]}"))     // true

	fmt.Println("------------------------------------------------------------------")

	//22 Min Stack
	minStack := Constructor()
	minStack.Push(-2)
	minStack.Push(0)
	minStack.Push(-3)
	fmt.Println("Min:", minStack.GetMin()) // Returns -3
	minStack.Pop()
	fmt.Println("Top:", minStack.Top())    // Returns 0
	fmt.Println("Min:", minStack.GetMin()) // Returns -2

	fmt.Println("------------------------------------------------------------------")
	// 23 GCD
	fmt.Println(greatestCommonDivisor(357, 234))

	fmt.Println("------------------------------------------------------------------")
	// 24 Add two Number from Linked List
	list1 := []int{1, 3, 5, 7, 9}
	list2 := []int{2, 4, 6, 8, 10}
	h1 := createNewLinkedList(list1)
	h2 := createNewLinkedList(list2)
	printList(h1)
	printList(h2)
	addRes := addTwoNumbers(h1, h2)
	printList(addRes)
	fmt.Println("------------------------------------------------------------------")

	root := &TreeNode{Val: 1}
	root.Left = &TreeNode{Val: 2, Left: &TreeNode{Val: 3}, Right: &TreeNode{Val: 4}}
	root.Right = &TreeNode{Val: 2, Left: &TreeNode{Val: 4}, Right: &TreeNode{Val: 3}}

	fmt.Println("Tree Node Symmetric : ", isSymmetric(root))

	// MinAbsoulteDifference : Leetcode 1200
	arr1200 := []int{40, 11, 26, 27, -20}
	res1200 := minAbsoluteDifference(arr1200)
	fmt.Println("Leetcode Question no 1200: Min Absolute Difference")
	fmt.Println(res1200)

	fmt.Println("Leetcode Question no 50: Pow(x,n)")
	fmt.Println(myPow(2.1, 3))
	op := majorityElementOptimised([]int{3, 2, 3})
	fmt.Println(op)

	fmt.Println("Leetcode Question no 75: Sort Colors")
	fmt.Println(sortColors([]int{2, 0, 2, 1, 1, 0}))

	fmt.Println("Leetcode Question no 75: Sort Colors")
	fmt.Println(maxArea([]int{1, 8, 6, 2, 5, 4, 8, 3, 7}))

	fmt.Println("Leetcode Question no 15: Three Sum ")
	fmt.Println(threeSum([]int{-1, 0, 1, 2, -1, -4}))

	fmt.Println("Leetcode Question no : Four Sum ")
	fmt.Println(fourSum([]int{1, 0, -1, 0, -2, 2}, 0))
	fmt.Println(fourSum([]int{2, 2, 2, 2, 2}, 8))

	fmt.Println("Leetcode Question no 74: Search a 2D matrix")
	fmt.Println(searchMatrix([][]int{{1, 3, 5, 7}, {10, 11, 16, 20}, {23, 30, 34, 60}}, 3))

	fmt.Println("Leetcode Question no 73.Set Matrix Zeros")
	setMatrixZeros([][]int{{1, 1, 1}, {1, 0, 1}, {1, 1, 1}})
	setMatrixZeros([][]int{{0, 1, 2, 0}, {3, 4, 5, 2}, {1, 3, 1, 5}})

	fmt.Println("Leetcode Question no 1910.Remove ALl Occurances of a Substring")
	s := "daabcbaabcbc"
	part := "abc"
	fmt.Println(removeOccurrences(s, part))

	fmt.Println("Leetcode Question no 56.Merge Intervals")
	intervals := [][]int{{1, 3}, {2, 6}, {8, 10}, {15, 18}}
	fmt.Println(merge(intervals))

	fmt.Println("Leetcode Question no 31.Next Permutation")
	numss := []int{1, 2, 3}
	nextPermutation(numss)

	fmt.Println("Leetcode Question no 443.String Compression")
	chars := []byte{'a', 'a', 'b', 'b', 'c', 'c', 'c'}
	fmt.Println(compress(chars))

	fmt.Println("Leetcode Question no 567.Permutation in string")
	s1 := "adc"
	s2 := "dcda"
	fmt.Println(checkInclusion(s1, s2))

	fmt.Println("Leetcode Question no 14.LongestCommonPrefix")
	strs := []string{"flower", "flow", "flight"}
	fmt.Println(longestCommonPrefix(strs))

	fmt.Println("Leetcode Question no 76. Minimum Window Substring")
	st := "ADOBECODEBANC"
	t := "ABC"
	fmt.Println(minWindow(st, t))

	fmt.Println("Leetcode Question no 1392. Longest Happy Prefix")
	sss := "level"
	fmt.Println(longestPrefix(sss))

	fmt.Println("Leetcode question no 54.Spiral Matrix")
	matrix := [][]int{{1, 2, 3}, {4, 5, 6}, {7, 8, 9}}
	// matrix := [][]int{{1, 2, 3, 4}, {5, 6, 7, 8}, {9, 10, 11, 12}}
	fmt.Println(spiralOrder(matrix))

	fmt.Println("Leetcode question no 287. Find the Duplicate Number")
	numsss := []int{1, 3, 4, 2, 2}
	fmt.Println(findDuplicate(numsss))

	fmt.Println("Leetcode question no 240. Search a 2D Matrix II")
	matrix2 := [][]int{{1, 4, 7, 11, 15}, {2, 5, 8, 12, 19}, {3, 6, 9, 16, 22}, {10, 13, 14, 17, 24}, {18, 21, 23, 26, 30}}
	target2 := 5
	fmt.Println(searchMatrix2(matrix2, target2))

	fmt.Println("Leetcode question no 239. Sliding Window Maximum")
	numbers := []int{1, 3, -1, -3, 5, 3, 6, 7}
	e := 3
	fmt.Println(maxSlidingWindow(numbers, e))

	fmt.Println("Leetcode question no 84. Largest Rectangle in Histogram")
	heights := []int{2, 1, 5, 6, 2, 3}
	fmt.Println(largestRectangleArea(heights))
}
