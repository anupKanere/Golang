package main

/*
Leetcode question no 239. Sliding Window Maximum
DS used - Double ended queue
*/

func maxSlidingWindow(nums []int, k int) []int {

	n := len(nums)
	res := make([]int, 0)
	deque := make([]int, 0)

	for i := 0; i < n; i++ {

		// remove elements outside curr window from front
		if len(deque) > 0 && deque[0] <= i-k {
			deque = deque[1:]
		}

		//remove smaller elements from the back
		for len(deque) > 0 && nums[deque[len(deque)-1]] <= nums[i] {
			deque = deque[:len(deque)-1]
		}

		// Push curr index from back
		deque = append(deque, i)

		// append maxVal(front of deque) to res only if i >= k-1
		if i >= k-1 {
			res = append(res, nums[deque[0]])
		}
	}

	return res
}
